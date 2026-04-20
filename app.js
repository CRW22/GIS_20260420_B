const DEFAULT_CENTER = [25.0478, 121.517];
const DEFAULT_ZOOM = 13;
const WALKING_SPEED_M_PER_MIN = 75;
const OSM_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_REFERRER_POLICY = "strict-origin-when-cross-origin";

const map = L.map("map", {
  zoomControl: false,
  minZoom: 11,
}).setView(DEFAULT_CENTER, DEFAULT_ZOOM);

L.control.zoom({ position: "bottomright" }).addTo(map);

L.tileLayer(OSM_TILE_URL, {
  maxZoom: 19,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>',
  referrerPolicy: TILE_REFERRER_POLICY,
}).addTo(map);

const originMarker = L.marker(DEFAULT_CENTER, {
  draggable: true,
  title: "起點",
}).addTo(map);

let destinationMarker = null;
let spots = [];
let topCandidates = [];

const candidateLayer = L.layerGroup().addTo(map);
const routeLayer = L.layerGroup().addTo(map);

const locateButton = document.getElementById("locate-me");
const resetButton = document.getElementById("reset-map");
const locationStatus = document.getElementById("location-status");
const modeSummary = document.getElementById("mode-summary");
const resultMode = document.getElementById("result-mode");
const routeSummary = document.getElementById("route-summary");
const resultList = document.getElementById("result-list");
const datasetCount = document.getElementById("dataset-count");

originMarker.bindPopup("起點：可拖曳或重新定位。");

locateButton.addEventListener("click", () => {
  useCurrentLocation();
});

resetButton.addEventListener("click", () => {
  map.flyTo(DEFAULT_CENTER, DEFAULT_ZOOM, { duration: 0.7 });
  originMarker.setLatLng(DEFAULT_CENTER);
  clearDestination();
  recomputePlan();
});

originMarker.on("dragend", () => {
  recomputePlan();
});

map.on("click", (event) => {
  createOrMoveDestination(event.latlng);
  recomputePlan();
});

async function loadSpots() {
  const response = await fetch("./data/processed/taipei_cool_spots.geojson");
  if (!response.ok) {
    throw new Error(`GeoJSON 載入失敗：${response.status}`);
  }

  const geojson = await response.json();
  spots = geojson.features.map((feature) => feature.properties);
  datasetCount.textContent = String(spots.length);
}

function createOrMoveDestination(latlng) {
  if (!destinationMarker) {
    destinationMarker = L.marker(latlng, {
      draggable: true,
      title: "終點",
    }).addTo(map);
    destinationMarker.bindPopup("終點：可拖曳或重新設定。");
    destinationMarker.on("dragend", () => {
      recomputePlan();
    });
    return;
  }

  destinationMarker.setLatLng(latlng);
}

function clearDestination() {
  if (!destinationMarker) {
    return;
  }

  map.removeLayer(destinationMarker);
  destinationMarker = null;
}

function useCurrentLocation() {
  if (!navigator.geolocation) {
    locationStatus.textContent = "瀏覽器不支援定位";
    locationStatus.classList.add("warn");
    return;
  }

  locationStatus.textContent = "定位中…";
  locationStatus.classList.remove("warn");

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const latlng = L.latLng(position.coords.latitude, position.coords.longitude);
      originMarker.setLatLng(latlng);
      map.flyTo(latlng, 15, { duration: 0.7 });
      locationStatus.textContent = "已使用目前定位";
      recomputePlan();
    },
    () => {
      locationStatus.textContent = "定位被拒絕，請拖曳起點";
      locationStatus.classList.add("warn");
    },
    { enableHighAccuracy: true, timeout: 8000 },
  );
}

function metersBetween(a, b) {
  const earthRadius = 6371000;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const haversine =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.sqrt(haversine));
}

function toPlanarPoint(latlng, referenceLat) {
  const latFactor = 110540;
  const lngFactor = 111320 * Math.cos((referenceLat * Math.PI) / 180);
  return {
    x: latlng.lng * lngFactor,
    y: latlng.lat * latFactor,
  };
}

function projectToSegment(origin, destination, point) {
  const referenceLat = (origin.lat + destination.lat) / 2;
  const a = toPlanarPoint(origin, referenceLat);
  const b = toPlanarPoint(destination, referenceLat);
  const p = toPlanarPoint(point, referenceLat);

  const ab = { x: b.x - a.x, y: b.y - a.y };
  const ap = { x: p.x - a.x, y: p.y - a.y };
  const abLengthSquared = ab.x ** 2 + ab.y ** 2;

  if (abLengthSquared === 0) {
    return { t: 0, distanceToSegment: Math.hypot(ap.x, ap.y) };
  }

  const t = (ap.x * ab.x + ap.y * ab.y) / abLengthSquared;
  const closest = {
    x: a.x + ab.x * t,
    y: a.y + ab.y * t,
  };

  return {
    t,
    distanceToSegment: Math.hypot(p.x - closest.x, p.y - closest.y),
  };
}

function amenityScore(spot) {
  let score = 0;

  if (spot.place_type === "室內") {
    score += 2;
  }

  if (spot.has_ac === "yes") {
    score += 3;
  } else if (spot.has_ac === "partial") {
    score += 1;
  }

  if (spot.has_water === "yes") {
    score += 2;
  }

  if (spot.has_seat !== "no") {
    score += 1;
  }

  return score;
}

function corridorScore(distanceToSegment) {
  if (distanceToSegment <= 150) {
    return 3;
  }
  if (distanceToSegment <= 300) {
    return 2;
  }
  return 1;
}

function detourPenalty(detourRatio) {
  if (detourRatio > 1.5) {
    return 2;
  }
  if (detourRatio > 1.2) {
    return 1;
  }
  return 0;
}

function destinationProximityScore(distanceToDestination) {
  if (distanceToDestination <= 200) {
    return 3;
  }
  if (distanceToDestination <= 400) {
    return 2;
  }
  return 1;
}

function formatMinutes(distanceMeters) {
  return Math.max(1, Math.round(distanceMeters / WALKING_SPEED_M_PER_MIN));
}

function buildNavigationUrl(origin, waypoint, destination) {
  const params = new URLSearchParams({
    api: "1",
    origin: `${origin.lat},${origin.lng}`,
    destination: `${destination.lat},${destination.lng}`,
    waypoints: `${waypoint.lat},${waypoint.lng}`,
    travelmode: "walking",
  });

  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

function recomputePlan() {
  candidateLayer.clearLayers();
  routeLayer.clearLayers();
  resultList.innerHTML = "";
  topCandidates = [];

  if (!destinationMarker) {
    routeSummary.className = "summary-card muted";
    resultMode.textContent = "等待終點";
    modeSummary.textContent = "尚未設定終點。請點地圖選擇下一個目的地。";
    routeSummary.innerHTML = "設定終點後，這裡會顯示推薦中繼點、分數與導航連結。";
    return;
  }

  const origin = originMarker.getLatLng();
  const destination = destinationMarker.getLatLng();
  const directDistance = Math.max(1, metersBetween(origin, destination));
  const almostSamePoint = directDistance < 120;

  let mode = "走廊模式";
  let candidates = spots
    .map((spot) => {
      const point = L.latLng(spot.lat, spot.lng);
      const distanceFromOrigin = metersBetween(origin, point);
      const distanceToDestination = metersBetween(point, destination);
      const projection = projectToSegment(origin, destination, point);
      const detourRatio = (distanceFromOrigin + distanceToDestination) / directDistance;
      const score =
        corridorScore(projection.distanceToSegment) +
        amenityScore(spot) -
        detourPenalty(detourRatio);

      return {
        ...spot,
        point,
        distanceFromOrigin,
        distanceToDestination,
        corridorDistance: projection.distanceToSegment,
        projectionT: projection.t,
        detourRatio,
        totalDistance: distanceFromOrigin + distanceToDestination,
        score,
      };
    })
    .filter((candidate) => {
      if (almostSamePoint) {
        return false;
      }

      return (
        candidate.projectionT >= 0 &&
        candidate.projectionT <= 1 &&
        candidate.corridorDistance <= 500
      );
    })
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }
      if (left.corridorDistance !== right.corridorDistance) {
        return left.corridorDistance - right.corridorDistance;
      }
      return left.totalDistance - right.totalDistance;
    });

  if (!candidates.length) {
    mode = "終點周邊模式";
    candidates = spots
      .map((spot) => {
        const point = L.latLng(spot.lat, spot.lng);
        const distanceFromOrigin = metersBetween(origin, point);
        const distanceToDestination = metersBetween(point, destination);
        const score = destinationProximityScore(distanceToDestination) + amenityScore(spot);

        return {
          ...spot,
          point,
          distanceFromOrigin,
          distanceToDestination,
          corridorDistance: null,
          projectionT: null,
          detourRatio: null,
          totalDistance: distanceFromOrigin + distanceToDestination,
          score,
        };
      })
      .filter((candidate) => candidate.distanceToDestination <= 700)
      .sort((left, right) => {
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        if (left.distanceToDestination !== right.distanceToDestination) {
          return left.distanceToDestination - right.distanceToDestination;
        }
        return left.totalDistance - right.totalDistance;
      });
  }

  resultMode.textContent = mode;
  modeSummary.textContent =
    mode === "走廊模式"
      ? "已依起點到終點的直線走廊挑選候選點。"
      : "走廊內無候選點，改以終點 700 公尺內的高分點排序。";

  L.polyline([origin, destination], {
    color: "#9cb0bb",
    weight: 2,
    dashArray: "6 8",
  }).addTo(routeLayer);

  if (!candidates.length) {
    routeSummary.className = "summary-card muted";
    routeSummary.innerHTML = `
      <strong>附近沒有合適的涼適點</strong><br />
      請換一個終點、把起點移近台北市範圍，或直接改用一般步行導航。
    `;
    resultList.innerHTML = `
      <article class="empty-card">
        <strong>沒有候選點</strong>
        <p class="muted">目前沒有符合條件的中繼涼適點。</p>
      </article>
    `;
    return;
  }

  topCandidates = candidates.slice(0, 3);
  const best = topCandidates[0];
  const bestRouteDistance = best.totalDistance;
  const navigationUrl = buildNavigationUrl(origin, best.point, destination);

  L.polyline([origin, best.point, destination], {
    color: "#0e6b74",
    weight: 4,
    opacity: 0.85,
  }).addTo(routeLayer);

  topCandidates.forEach((candidate, index) => {
    const isBest = index === 0;
    const icon = L.divIcon({
      className: "",
      html: `<div class="candidate-icon ${isBest ? "best" : "alt"}">${index + 1}</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const marker = L.marker(candidate.point, { icon }).addTo(candidateLayer);
    marker.bindPopup(renderPopup(candidate, index === 0, origin, destination), {
      maxWidth: 320,
    });

    candidate.marker = marker;
  });

  routeSummary.className = "summary-card best-card";
  routeSummary.innerHTML = `
    <h3>最佳中繼點：${best.name}</h3>
    <div class="meta">
      <span class="chip">總分 ${best.score}</span>
      <span class="chip warm">${Math.round(best.distanceFromOrigin)}m 離起點</span>
      <span class="chip">${Math.round(best.distanceToDestination)}m 離終點</span>
    </div>
    <p class="score-line">建議直線步行距離約 ${Math.round(bestRouteDistance)} 公尺，估計 ${formatMinutes(bestRouteDistance)} 分鐘。</p>
    <a class="external-link" href="${navigationUrl}" target="_blank" rel="noreferrer">
      交給外部地圖做步行導航
    </a>
  `;

  topCandidates.forEach((candidate, index) => {
    const card = document.createElement("article");
    card.className = index === 0 ? "best-card" : "result-card";
    card.innerHTML = index === 0
      ? renderCardBody(candidate, index, origin, destination, true)
      : `<button type="button" data-id="${candidate.id}">${renderCardBody(
          candidate,
          index,
          origin,
          destination,
          false,
        )}</button>`;

    const button = card.querySelector("button");
    if (button) {
      button.addEventListener("click", () => {
        candidate.marker.openPopup();
        map.flyTo(candidate.point, 15, { duration: 0.7 });
      });
    }

    resultList.appendChild(card);
  });
}

function renderCardBody(candidate, index, origin, destination, includeLink) {
  const badges = [
    candidate.place_type,
    candidate.has_ac === "yes" ? "冷氣" : candidate.has_ac === "partial" ? "部分冷氣" : "無冷氣",
    candidate.has_water === "yes" ? "可補水" : "無飲水",
    candidate.has_seat !== "no" ? "可坐" : "無座位",
  ];

  const link = includeLink
    ? `<a class="external-link" href="${buildNavigationUrl(origin, candidate.point, destination)}" target="_blank" rel="noreferrer">步行導航連結</a>`
    : "";

  return `
    <h3>${index + 1}. ${candidate.name}</h3>
    <div class="meta">
      <span class="chip">總分 ${candidate.score}</span>
      <span class="chip">${candidate.district}</span>
      ${badges.map((badge) => `<span class="chip">${badge}</span>`).join("")}
    </div>
    <p class="score-line">起點 ${Math.round(candidate.distanceFromOrigin)}m · 終點 ${Math.round(
      candidate.distanceToDestination,
    )}m${candidate.corridorDistance !== null ? ` · 離走廊 ${Math.round(candidate.corridorDistance)}m` : ""}</p>
    <p class="hours-line"><strong>開放時間：</strong>${candidate.open_hours_raw || "未提供"}</p>
    ${candidate.note ? `<p class="note-line"><strong>備註：</strong>${candidate.note}</p>` : ""}
    ${link}
  `;
}

function renderPopup(candidate, isBest, origin, destination) {
  return `
    <article class="popup">
      <h3>${isBest ? "最佳中繼點" : "候選涼適點"}：${candidate.name}</h3>
      <p><strong>${candidate.place_type}</strong> · ${candidate.district}</p>
      <p>分數 ${candidate.score}，距起點 ${Math.round(candidate.distanceFromOrigin)}m，距終點 ${Math.round(
        candidate.distanceToDestination,
      )}m。</p>
      <p><strong>開放時間：</strong>${candidate.open_hours_raw || "未提供"}</p>
      ${candidate.note ? `<p><strong>備註：</strong>${candidate.note}</p>` : ""}
      <p><a href="${buildNavigationUrl(origin, candidate.point, destination)}" target="_blank" rel="noreferrer">用外部地圖做步行導航</a></p>
    </article>
  `;
}

loadSpots()
  .then(() => {
    useCurrentLocation();
    recomputePlan();
  })
  .catch((error) => {
    routeSummary.className = "summary-card";
    routeSummary.innerHTML = `<strong>資料載入失敗</strong><br />${error.message}`;
    resultMode.textContent = "資料錯誤";
    modeSummary.textContent = "無法讀取涼適點資料。";
  });
