const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const CACHE_MINUTES = 30;

export async function searchPlaces(name, signal) {
  const query = name.trim();
  if (!query) return [];
  const url = new URL(GEO_URL);
  url.search = new URLSearchParams({
    name: query, count: "10", language: "ru", countryCode: "KZ"
  }).toString();
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Ошибка поиска места: ${response.status}`);
  const json = await response.json();
  return (json.results ?? []).map(item => ({
    name: item.name,
    admin1: item.admin1 ?? "",
    country: item.country ?? "Казахстан",
    lat: item.latitude,
    lon: item.longitude
  }));
}

function cacheKey(places, dates) {
  const coords = places.map(p => `${Number(p.lat).toFixed(4)},${Number(p.lon).toFixed(4)}`).join("|");
  return `weekend-forecast:${coords}:${dates.join(",")}`;
}

export async function getForecast(places, dates, signal) {
  if (!places.length || !dates.length) return [];
  const key = cacheKey(places, dates);
  try {
    const cached = JSON.parse(localStorage.getItem(key) || "null");
    if (cached && Date.now() - cached.savedAt < CACHE_MINUTES * 60 * 1000) return cached.data;
  } catch { /* повреждённый кеш просто игнорируем */ }

  const params = new URLSearchParams({
    latitude: places.map(p => p.lat).join(","),
    longitude: places.map(p => p.lon).join(","),
    daily: "temperature_2m_max,precipitation_probability_max,sunshine_duration,wind_speed_10m_max",
    timezone: "Asia/Almaty",
    start_date: dates[0],
    end_date: dates[dates.length - 1]
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params}`;
  let response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Не удалось подключиться к сервису прогноза. Проверьте интернет.");
  }
  if (!response.ok) {
    if (response.status === 400) throw new Error("Сервис не принял даты или координаты (ошибка 400). Выберите доступные даты.");
    throw new Error(`Ошибка сервиса прогноза: ${response.status}`);
  }
  const json = await response.json();
  const data = Array.isArray(json) ? json : [json];
  try { localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data })); } catch { /* кеш необязателен */ }
  return data;
}