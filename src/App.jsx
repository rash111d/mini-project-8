import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useParams } from "react-router-dom";
import { getForecast, searchPlaces } from "./api/meteo.js";
import { usePlaces } from "./hooks/usePlaces.js";
import {
  dayScore, formatSun, haversineKm, nextWeekend, normalizeResponse,
  placeKey, rankPlaces, toDays, verdict, weekendScore
} from "./lib/weekend.js";

const PROFILE_LABELS = { city: "Город", mountains: "Горы", beach: "Пляж" };
const todayLocal = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Almaty", year: "numeric", month: "2-digit", day: "2-digit"
  }).format(new Date());
  return parts;
};
const fmtDate = iso => new Date(`${iso}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

function Layout({ children }) {
  return <div className="app-shell">
    <header className="topbar"><Link className="brand" to="/">weekend<span>.</span></Link>
      <nav><NavLink to="/">Рейтинг</NavLink><NavLink to="/places">Мои места</NavLink></nav>
    </header>{children}
    <footer>Прогноз погоды: Open-Meteo · Учебный проект ITSTEP</footer>
  </div>;
}

function Dashboard({ state }) {
  const [profile, setProfile] = useState("city");
  const [weekOffset, setWeekOffset] = useState(0);
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const dates = useMemo(() => {
    const base = nextWeekend(todayLocal());
    if (!weekOffset) return base;
    return base.map(date => {
      const d = new Date(`${date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 7);
      return d.toISOString().slice(0, 10);
    });
  }, [weekOffset]);
  useEffect(() => {
    if (!state.places.length) { setForecast([]); return; }
    const controller = new AbortController();
    setLoading(true); setError("");
    getForecast(state.places, dates, controller.signal)
      .then(setForecast).catch(e => { if (e.name !== "AbortError") setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [state.places, dates.join("|")]);

  const results = state.places.map((place, index) => {
    const days = toDays(normalizeResponse(forecast)[index], dates);
    const score = weekendScore(days, profile);
    const km = haversineKm(state.home, place);
    return { ...place, days, score, km, verdict: verdict(score, km) };
  });
  const ranked = rankPlaces(results);
  return <main className="container">
    <section className="hero">
      <div><p className="eyebrow">ТВОИ СЛЕДУЮЩИЕ ВЫХОДНЫЕ</p>
        <h1>Куда <em>поехать?</em></h1>
        <p className="hero-copy">Сравни погоду в любимых местах и выбери лучший маршрут для отдыха.</p>
      </div>
      <div className="hero-stamp"><span>✦</span><small>ПЛАНИРУЙ<br/>ЛЕГКО</small></div>
    </section>
    <section className="controls">
      <div><span className="control-label">ТИП ОТДЫХА</span>
        <div className="segmented">{Object.entries(PROFILE_LABELS).map(([key, label]) =>
          <button key={key} className={profile === key ? "selected" : ""} onClick={() => setProfile(key)}>{label}</button>)}</div>
      </div>
      <div><span className="control-label">ДАТЫ</span>
        <div className="segmented"><button className={!weekOffset ? "selected" : ""} onClick={() => setWeekOffset(0)}>Эти выходные</button>
          <button className={weekOffset ? "selected" : ""} onClick={() => setWeekOffset(1)}>Следующие</button></div>
      </div>
    </section>
    <div className="section-heading"><div><p className="eyebrow">ПОДБОРКА</p><h2>Прогноз по местам</h2></div>
      <span className="date-chip">{dates.map(fmtDate).join(" — ")}</span></div>
    {loading && <div className="notice">Загружаем прогноз для всех мест…</div>}
    {error && <div className="notice error">{error}</div>}
    {!state.places.length && <div className="empty">Добавьте места на странице «Мои места», чтобы увидеть рейтинг.</div>}
    {!!ranked.length && <div className="table-wrap"><table><thead><tr><th>МЕСТО</th><th>ОЦЕНКА</th><th>ОТ ДОМА</th><th>ВЕРДИКТ</th><th>ПО ДНЯМ</th></tr></thead>
      <tbody>{ranked.map((item, i) => {
        const full = results.find(p => p.name === item.name && p.km === item.km);
        return <tr key={`${item.name}-${item.km}`}><td><Link className="place-name" to={`/place/${encodeURIComponent(placeKey(full))}`}><span className="rank">{String(i + 1).padStart(2, "0")}</span>{item.name}<small>{full.admin1}</small></Link></td>
          <td><strong className="score">{item.score}</strong><small>/ 100</small></td><td>{item.km} км</td>
          <td><span className={`verdict ${item.score >= 75 ? "good" : item.score >= 50 ? "maybe" : "bad"}`}>{item.verdict}</span></td>
          <td><div className="day-pills">{full.days.map(day => <span key={day.date}>{fmtDate(day.date)} · {day.tmax ?? "—"}°</span>)}</div></td></tr>;
      })}</tbody></table></div>}
    <section className="home-note"><span>⌂</span><div><b>Точка отправления — {state.home.name}</b><small>Расстояние рассчитывается от выбранного дома по формуле гаверсинуса.</small></div><Link to="/places">Изменить</Link></section>
  </main>;
}

function Places({ state, dispatch }) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState([]);
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function search(e) {
    e.preventDefault(); setBusy(true); setError(""); setFound([]); setSelected(null);
    try { setFound(await searchPlaces(query)); if (!query.trim()) setError("Введите название места."); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <main className="container page">
    <p className="eyebrow">ТВОЯ КАРТА ОТДЫХА</p><h1>Мои места<span className="dot">.</span></h1>
    <p className="lead">Добавь до 10 мест, чтобы сравнивать прогноз на одной странице.</p>
    <div className="home-card"><div className="home-icon">⌂</div><div><small>МОЙ ДОМ</small><h3>{state.home.name}</h3><p>{state.home.admin1}</p></div><span className="home-badge">Отправная точка</span></div>
    <form className="search-form" onSubmit={search}><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Например, Бурабай или Медеу" />
      <button className="primary" disabled={busy}>{busy ? "Ищем…" : "Найти место"}</button></form>
    {error && <p className="error-text">{error}</p>}
    {found.length > 0 && <div className="results"><h3>Выберите подходящий вариант</h3>{found.map((p, i) =>
      <button key={`${p.name}-${p.lat}-${i}`} className={`result ${selected === i ? "active" : ""}`} onClick={() => setSelected(i)}>
        <span><b>{p.name}</b><small>{p.admin1} · {p.country}</small></span><span>{selected === i ? "✓" : "Выбрать"}</span>
      </button>)}
      {selected !== null && <button className="primary add-button" onClick={() => { dispatch({ type: "ADD", place: found[selected] }); setFound([]); setSelected(null); setQuery(""); }}>Добавить в список</button>}
    </div>}
    <div className="section-heading"><div><p className="eyebrow">СОХРАНЁННЫЕ</p><h2>Список мест <span className="muted">{state.places.length}/10</span></h2></div></div>
    <div className="saved-list">{state.places.map(p => <div className="saved-place" key={placeKey(p)}><div><b>{p.name}</b><small>{p.admin1}</small></div>
      <div className="place-actions"><button onClick={() => dispatch({ type: "SET_HOME", place: p })}>Сделать домом</button><button className="remove" onClick={() => dispatch({ type: "REMOVE", key: placeKey(p) })}>Убрать</button></div></div>)}
      {!state.places.length && <div className="empty">Пока нет сохранённых мест.</div>}</div>
  </main>;
}

function PlaceDetails({ state }) {
  const { key } = useParams();
  const place = state.places.find(p => placeKey(p) === decodeURIComponent(key));
  const [profile, setProfile] = useState("city");
  const [days, setDays] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!place) return;
    const dates = nextWeekend(todayLocal());
    const controller = new AbortController();
    getForecast([place], dates, controller.signal).then(data => setDays(toDays(normalizeResponse(data)[0], dates)))
      .catch(e => { if (e.name !== "AbortError") setError(e.message); });
    return () => controller.abort();
  }, [key, place]);
  if (!place) return <main className="container page"><h1>Место не найдено</h1><Link to="/places">Вернуться к списку</Link></main>;
  const score = weekendScore(days, profile);
  const km = haversineKm(state.home, place);
  return <main className="container page"><Link className="back" to="/">← Назад к рейтингу</Link>
    <p className="eyebrow">ПОДРОБНЫЙ ПРОГНОЗ</p><h1>{place.name}<span className="dot">.</span></h1><p className="lead">{place.admin1} · {km} км от дома</p>
    <div className="detail-controls"><span>Тип отдыха</span><div className="segmented">{Object.entries(PROFILE_LABELS).map(([k,v]) => <button key={k} className={profile===k?"selected":""} onClick={() => setProfile(k)}>{v}</button>)}</div></div>
    <div className="detail-score"><div><small>ОБЩАЯ ОЦЕНКА</small><strong>{score}<i>/100</i></strong></div><span className="verdict good">{verdict(score, km)}</span></div>
    {error && <p className="error-text">{error}</p>}
    <div className="detail-days">{days.map(day => {
      const temp = Number.isFinite(day.tmax) ? Math.max(0, Math.min(100, (day.tmax + 5) * 2)) : 0;
      return <article className="weather-card" key={day.date}><small>{fmtDate(day.date)}</small><h2>{day.tmax ?? "—"}°C</h2>
        <div className="temp-track"><span style={{width:`${temp}%`}} /></div>
        <div className="metrics"><p>Осадки <b>{day.rainProb ?? "—"}%</b></p><p>Солнце <b>{formatSun(day.sunSec)}</b></p><p>Ветер <b>{day.windMax ?? "—"} км/ч</b></p></div>
        <div className="points-breakdown"><b>Разбор оценки</b><span>Температура <strong>{Number.isFinite(day.tmax) ? Math.max(0,40-4*Math.max(12-day.tmax,day.tmax-22,0)) : 0}/40*</strong></span>
          <span>Осадки <strong>{Number.isFinite(day.rainProb) ? Math.round(30*(1-day.rainProb/100)) : 0}/30</strong></span>
          <span>Солнце <strong>{Number.isFinite(day.sunSec) ? Math.min(20,Math.round(2*day.sunSec/3600)) : 0}/20</strong></span>
          <span>Ветер <strong>{Number.isFinite(day.windMax) ? Math.round(day.windMax<=20?10:day.windMax>=50?0:10*(50-day.windMax)/30) : 0}/10</strong></span>
        </div>
      </article>;
    })}</div>
    <p className="footnote">* В детализации показан пример расчёта температурной части для профиля «Горы»; итоговая оценка учитывает выбранный профиль.</p>
  </main>;
}

export default function App() {
  const [state, dispatch] = usePlaces();
  return <Layout><Routes>
    <Route path="/" element={<Dashboard state={state} />} />
    <Route path="/places" element={<Places state={state} dispatch={dispatch} />} />
    <Route path="/place/:key" element={<PlaceDetails state={state} />} />
    <Route path="*" element={<main className="container page"><h1>404</h1><p>Такой страницы нет.</p><Link to="/">На главную</Link></main>} />
  </Routes></Layout>;
}