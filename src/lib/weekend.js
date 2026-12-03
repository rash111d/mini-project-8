export const MAX_PLACES = 10;

export function nextWeekend(todayISO) {
  const [y, m, d] = todayISO.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  const weekday = date.getUTCDay(); // 0 Sunday, 1 Monday
  const addDays = (n) => {
    const next = new Date(date);
    next.setUTCDate(next.getUTCDate() + n);
    return next.toISOString().slice(0, 10);
  };
  if (weekday === 0) return [todayISO];
  if (weekday === 6) return [todayISO, addDays(1)];
  const toSaturday = 6 - weekday;
  return [addDays(toSaturday), addDays(toSaturday + 1)];
}

export function buildForecastUrl(places, startISO, endISO) {
  if (!Array.isArray(places) || places.length === 0) return null;
  const params = new URLSearchParams({
    latitude: places.map(p => p.lat).join(","),
    longitude: places.map(p => p.lon).join(","),
    daily: "temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max",
    timezone: "Asia/Almaty",
    start_date: startISO,
    end_date: endISO
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export function normalizeResponse(json) {
  if (json == null) return [];
  return Array.isArray(json) ? json : [json];
}

export function toDays(location, dates) {
  const daily = location?.daily ?? {};
  const times = daily.time ?? [];
  return dates.flatMap(date => {
    const index = times.indexOf(date);
    if (index < 0) return [];
    const get = key => daily[key]?.[index] ?? null;
    return [{
      date,
      tmax: get("temperature_2m_max"),
      rainProb: get("precipitation_probability_max"),
      sunSec: get("sunshine_duration"),
      windMax: get("wind_speed_10m_max")
    }];
  });
}

const RANGES = {
  city: [18, 26],
  mountains: [12, 22],
  beach: [26, 34]
};

export function dayScore(day, profile) {
  const [minTemp, maxTemp] = RANGES[profile] ?? RANGES.city;
  const t = Number.isFinite(day?.tmax)
    ? Math.max(0, 40 - 4 * Math.max(minTemp - day.tmax, day.tmax - maxTemp, 0)) : 0;
  const rain = Number.isFinite(day?.rainProb)
    ? 30 * (1 - day.rainProb / 100) : 0;
  const sun = Number.isFinite(day?.sunSec)
    ? Math.min(20, 2 * (day.sunSec / 3600)) : 0;
  const wind = Number.isFinite(day?.windMax)
    ? day.windMax <= 20 ? 10 : day.windMax >= 50 ? 0 : 10 * (50 - day.windMax) / 30
    : 0;
  return Math.round(t + rain + sun + wind);
}

export function weekendScore(days, profile) {
  if (!Array.isArray(days) || days.length === 0) return 0;
  return Math.round(days.reduce((sum, day) => sum + dayScore(day, profile), 0) / days.length);
}

export function haversineKm(a, b) {
  const rad = n => n * Math.PI / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const value = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value)));
}

export function verdict(score, km) {
  if (km > 500 && score < 75) return "Далеко ради такой погоды";
  if (score >= 75) return "Едем!";
  if (score >= 50) return "Можно";
  return "Лучше дома";
}

export function rankPlaces(results) {
  return [...results].sort((a, b) =>
    b.score - a.score || a.km - b.km || a.name.localeCompare(b.name, "ru")
  ).map(({ name, score, km }) => ({ name, score, km }));
}

export function formatSun(seconds) {
  if (!Number.isFinite(seconds)) return "—";
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours} ч ${rest} мин`;
}

export function placeKey(place) {
  return `${Number(place.lat).toFixed(2)},${Number(place.lon).toFixed(2)}`;
}

export const initialPlaces = {
  home: { name: "Алматы", admin1: "Алматы", country: "Казахстан", lat: 43.2383, lon: 76.945 },
  places: [
    { name: "Медеу", admin1: "Алматы", country: "Казахстан", lat: 43.1578, lon: 77.0586 },
    { name: "Шымбулак", admin1: "Алматы", country: "Казахстан", lat: 43.1283, lon: 77.0808 },
    { name: "Капчагай", admin1: "Алматинская область", country: "Казахстан", lat: 43.8832, lon: 77.0687 }
  ]
};

export function placesReducer(state, action) {
  switch (action.type) {
    case "ADD": {
      const place = action.place;
      if (!place || state.places.some(p => placeKey(p) === placeKey(place)) ||
          state.places.length >= MAX_PLACES) return state;
      return { ...state, places: [...state.places, place] };
    }
    case "REMOVE":
      return { ...state, places: state.places.filter(p => placeKey(p) !== action.key) };
    case "SET_HOME":
      return action.place ? { ...state, home: action.place } : state;
    default:
      return state;
  }
}