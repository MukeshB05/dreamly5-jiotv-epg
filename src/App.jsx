import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock3, Radio, RefreshCw, Search, Tv } from "lucide-react";

const todayIST = () => new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
}).format(new Date());

async function api(path, signal) {
  const response = await fetch(path, { signal, headers: { Accept: "application/json" } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function formatTime(value) {
  if (!value) return "Time unavailable";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true }).format(new Date(value));
}
function formatDate(value) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00+05:30`));
}
function duration(start, end) {
  if (!start || !end || end <= start) return "";
  const mins = Math.round((end - start) / 60000);
  return mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
}
function progress(p, now) {
  if (!p?.start || !p?.end || p.end <= p.start) return 0;
  return Math.max(0, Math.min(100, ((now - p.start) / (p.end - p.start)) * 100));
}
function ProgrammeCard({ programme, now }) {
  if (!programme) return <div className="empty-card">No programme information is available.</div>;
  const live = programme.start <= now && now < programme.end;
  return <article className="programme-card">
    <div className="programme-art">{programme.image && <img src={programme.image} alt="" onError={e => e.currentTarget.style.display = "none"} />}{!programme.image && <Tv size={27} />}{live && <span className="live-pill">● LIVE</span>}</div>
    <div className="programme-info"><div className="programme-meta"><span>{formatTime(programme.start)} – {formatTime(programme.end)}</span><span>{duration(programme.start, programme.end)}</span></div><h3>{programme.title}</h3>{programme.description && <p>{programme.description}</p>}{programme.category && <span className="category-tag">{programme.category}</span>}{live && <div className="progress-track"><span style={{ width: `${progress(programme, now)}%` }} /></div>}</div>
  </article>;
}
export default function App() {
  const [channels, setChannels] = useState([]);
  const [channelId, setChannelId] = useState("");
  const [date, setDate] = useState(todayIST());
  const [search, setSearch] = useState("");
  const [guide, setGuide] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [loadingChannels, setLoadingChannels] = useState(true);
  const [loadingGuide, setLoadingGuide] = useState(false);
  const [error, setError] = useState("");
  const [epgUpdatedAt, setEpgUpdatedAt] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    api("/api/epg/channels", controller.signal).then(data => {
      setChannels(data.channels || []);
      setChannelId(data.channels?.[0]?.id || "");
    }).catch(err => { if (err.name !== "AbortError") setError(err.message); })
      .finally(() => setLoadingChannels(false));
    return () => controller.abort();
  }, []);

  const loadGuide = useCallback(async (id, selectedDate, signal) => {
    if (!id || !selectedDate) return;
    setLoadingGuide(true); setError("");
    try { setGuide(await api(`/api/epg/${encodeURIComponent(id)}?date=${encodeURIComponent(selectedDate)}`, signal)); }
    catch (err) { if (err.name !== "AbortError") { setGuide(null); setError(err.message); } }
    finally { setLoadingGuide(false); }
  }, []);

  useEffect(() => {
    if (!channelId) return;
    const controller = new AbortController();
    loadGuide(channelId, date, controller.signal);
    return () => controller.abort();
  }, [channelId, date, loadGuide]);

  useEffect(() => {
    const controller = new AbortController();
    api("/api/epg/xmltv-status", controller.signal).then(data => {
      if (data.status === "success" && data.updatedAt) setEpgUpdatedAt(data.updatedAt);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const filteredChannels = useMemo(() => {
    const term = search.trim().toLowerCase();
    return channels.filter(c => !term || `${c.name} ${c.language} ${c.genre}`.toLowerCase().includes(term));
  }, [channels, search]);

  const selected = channels.find(c => c.id === channelId);
  const programmes = guide?.programmes || [];
  const today = date === todayIST();
  const current = today ? programmes.find(p => p.start && p.end && p.start <= now && now < p.end) : null;
  const upcoming = today ? programmes.filter(p => p.start && p.start > now) : programmes;
  function shiftDate(amount) {
    const d = new Date(`${date}T12:00:00+05:30`); d.setDate(d.getDate() + amount);
    setDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d));
  }

  return <main className="app-shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark"><Radio size={21}/></span><span>Dreamly<span className="brand-accent">5</span></span></a><div className="top-label"><span className="status-dot"/> JioTV Programme Guide</div></header>
    <section className="hero"><div><span className="eyebrow">YOUR ENTERTAINMENT, IN TIME</span><h1>TV Guide<span>.</span></h1><p>Discover what's on now and what's coming next across your channels.</p></div><div className="hero-icon"><Tv size={46}/></div></section>
    <section className="controls-panel">
      <div className="control-block channel-control"><label htmlFor="channel-search">FIND A CHANNEL</label><div className="search-wrap"><Search size={16}/><input id="channel-search" placeholder="Search channels…" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="Select channel" value={channelId} onChange={e=>setChannelId(e.target.value)} disabled={loadingChannels || !filteredChannels.length}>{loadingChannels && <option>Loading channels…</option>}{filteredChannels.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      <div className="control-block date-control"><label htmlFor="epg-date">PROGRAMME DATE</label><div className="date-row"><button className="icon-button" onClick={()=>shiftDate(-1)} aria-label="Previous day"><ChevronLeft size={18}/></button><div className="date-input-wrap"><CalendarDays size={17}/><input id="epg-date" type="date" value={date} onChange={e=>e.target.value&&setDate(e.target.value)}/></div><button className="icon-button" onClick={()=>shiftDate(1)} aria-label="Next day"><ChevronRight size={18}/></button><button className="today-button" onClick={()=>setDate(todayIST())}>Today</button></div></div>
      <button className="refresh-button" onClick={()=>loadGuide(channelId,date)} disabled={!channelId||loadingGuide}><RefreshCw size={16} className={loadingGuide?"spin":""}/> Refresh</button>
    </section>
    {error && <div className="error-banner"><strong>Unable to load EPG:</strong> {error}</div>}
    <section className="channel-heading"><div className="channel-identity"><div className="channel-logo">{selected?.logo?<img src={selected.logo} alt="" onError={e=>e.currentTarget.style.display="none"}/>:<Tv size={24}/>}</div><div><span className="eyebrow">CHANNEL SCHEDULE</span><h2>{selected?.name||"Select a channel"}</h2><p>{formatDate(date)} · India Standard Time</p></div></div><div className="programme-count"><strong>{programmes.length}</strong><span>programmes</span></div></section>
    <section className="now-next-grid">
      <div className="section-card"><div className="section-title"><span className="title-icon live-icon"><Radio size={17}/></span><div><h2>Now Playing</h2><p>Currently on air</p></div>{today&&<span className="live-pill">● LIVE</span>}</div>{loadingGuide?<div className="loading-line">Loading schedule…</div>:today?<ProgrammeCard programme={current} now={now}/>:<div className="empty-card">Current programme is available when Today is selected.</div>}</div>
      <div className="section-card"><div className="section-title"><span className="title-icon next-icon"><Clock3 size={17}/></span><div><h2>{today?"Up Next":"First Listed"}</h2><p>{today?"Coming up after the current show":"Schedule for selected date"}</p></div></div>{loadingGuide?<div className="loading-line">Loading schedule…</div>:<ProgrammeCard programme={upcoming[0]} now={now}/>}</div>
    </section>
    <section className="schedule-section"><div className="schedule-heading"><div><span className="eyebrow">FULL LINE-UP</span><h2>Programme Schedule</h2></div><span className="schedule-date">{formatDate(date)}</span></div>
      {loadingGuide?<div className="schedule-empty"><RefreshCw className="spin"/> Fetching programme schedule…</div>:programmes.length?<div className="timeline">{programmes.map((p,i)=><div className="timeline-row" key={p.id||i}><div className="timeline-time"><strong>{formatTime(p.start)}</strong><span>{formatTime(p.end)}</span></div><div className="timeline-marker"><span/></div><div className="timeline-content"><h3>{p.title}</h3>{p.description&&<p>{p.description}</p>}{p.category&&<span className="category-tag">{p.category}</span>}</div>{today&&p.start&&p.end&&p.start<=now&&now<p.end&&<span className="on-air-label">ON AIR</span>}</div>)}</div>:<div className="schedule-empty"><Tv size={25}/><strong>No schedule found</strong><span>There may be no EPG data for this channel and date, or the upstream service may be unavailable.</span></div>}
    </section>
    <footer><span>Dreamly<span className="brand-accent">5</span> TV Guide</span><span>Programme times shown in Asia/Kolkata (IST)</span><span>{epgUpdatedAt ? `EPG feed updated ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(epgUpdatedAt))}` : "EPG feed auto-update enabled"}</span></footer>
  </main>;
}
