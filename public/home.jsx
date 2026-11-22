// home.jsx — Radio Scorpio homepage

// --- Announcement chip, managed in my-scorpio → Formulieren → Aankondigingen ---
// The API only returns announcements that are active now (and, for form links,
// whose form is published), newest first. All of them are shown side by side.
const ANNOUNCEMENTS_API = 'https://public.radioscorpio.be/api/form/public/announcements';

function useActiveAnnouncements() {
  const [anns, setAnns] = React.useState([]);
  React.useEffect(() => {
    let alive = true;
    fetch(ANNOUNCEMENTS_API)
      .then(r => (r.ok ? r.json() : { announcements: [] }))
      .then(d => { if (alive) setAnns(d.announcements || []); })
      .catch(() => {});  // no announcement is better than a broken home page
    return () => { alive = false; };
  }, []);
  return anns;
}

// --- Hero chip: compact event card in the right column ----------------
function EventChipCard({ a, onClick }) {
  if (!a) return null;
  return (
    <div style={{
      border:'var(--hair) solid var(--ink)', background:'var(--paper)',
      width:300, maxWidth:'100%', position:'relative',
    }}>
      {/* Binder rings punched through the top edge — reads as a calendar
          page/planner rather than an alert banner. */}
      {Array.from({ length: 10 }, (_, i) => `${((i + 0.5) / 10) * 100}%`).map((left) => (
        <span key={left} aria-hidden="true" style={{
          position:'absolute', top:-8, left, transform:'translateX(-50%)',
          width:8, height:14, borderRadius:2, boxSizing:'border-box',
          border:'3px solid var(--ink)', background:'var(--paper)',
          zIndex:2,
        }}/>
      ))}
      <div style={{
        background: a.live ? '#e6283f' : 'var(--accent)',
        color: a.live ? '#f4f2ec' : 'var(--ink)',
        padding:'8px 14px',
        fontFamily:'"JetBrains Mono", monospace', fontSize:11,
        letterSpacing:'0.12em', textTransform:'uppercase', fontWeight:600,
        borderBottom:'var(--hair) solid var(--ink)',
        display:'flex', alignItems:'center', gap:8,
      }}>
        {a.live && <span className="dot pulse" style={{background:'#f4f2ec'}}/>}
        {a.live ? 'Live op locatie' : '✦ Aankondiging'}
      </div>
      <div style={{
        padding:'16px 16px 18px', color:'var(--ink)',
        backgroundImage:
          'linear-gradient(rgba(10,10,10,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(10,10,10,0.07) 1px, transparent 1px)',
        // 7 equal columns (one per weekday) × fixed-height hour rows.
        backgroundSize:'100% 24px, calc(100% / 7) 100%',
      }}>
        <div style={{
          fontFamily:'"Archivo", sans-serif', fontWeight:800,
          fontSize:24, lineHeight:1.05, letterSpacing:'-0.01em',
        }}>{a.title}</div>
        <div style={{
          fontFamily:'"JetBrains Mono", monospace', fontSize:12,
          letterSpacing:'0.06em', marginTop:8, opacity:0.7,
        }}>{a.kicker}</div>
        {a.cta && <a onClick={onClick} style={{
          display:'inline-flex', alignItems:'center', gap:8, cursor:'pointer',
          marginTop:16, background:'var(--ink)', color:'var(--paper)',
          padding:'9px 16px',
          fontFamily:'"JetBrains Mono", monospace', fontSize:12,
          letterSpacing:'0.08em', textTransform:'uppercase', fontWeight:600,
        }}>{a.cta} <span aria-hidden="true">→</span></a>}
      </div>
    </div>
  );
}

function Home({ setRoute, navigate, playing, setPlaying, nowPlaying }) {
  const anns = useActiveAnnouncements();
  const onAnnClick = (ann) => {
    if (ann?.href) { window.location.href = ann.href; return; }
    if (ann?.page && navigate) navigate(ann.page);
  };
  return (
    <>
      {/* HERO ─────────────────────────────────────────────── */}
      <section className="hero" data-screen-label="01 Home — Hero">
        <div className="grid"/>
        <svg className="scorpion" viewBox="0 0 100 80" aria-hidden="true">
          {/* very rough scorpion silhouette */}
          <path d="M20 50 Q25 35 45 38 Q55 35 65 40 Q72 38 75 45 Q70 50 72 55 Q78 50 85 52 Q82 60 75 58 Q72 65 65 62 Q60 70 55 65 Q50 70 45 65 Q35 70 30 60 Q22 60 20 50 Z M75 45 Q85 30 90 18 Q92 12 88 8 Q92 14 90 22 Q86 32 78 42 Z" fill="currentColor"/>
        </svg>
        <div className="inner">
                <div className="hero-head">
            <div>
              <h1>
                RADIO<br/>SCORPIO<br/><em>106<sup style={{fontSize:'0.5em', verticalAlign:'top', lineHeight:1}}>FM</sup></em>
              </h1>   
            <div className="meta">
              <div>
                <b>Sinds 1979</b>
                <span>Vrijwilligersradio Leuven</span>
              </div>
              <div>
                <b>168 uur / week</b>
                <span>Non-stop programma</span>
              </div>
              <div>
                <b>72 vrijwilligers</b>
                <span>Aan de knoppen</span>
              </div>
              <div>
                <b>20+ programma's</b>
                <span>Geen reclame</span>
              </div>
            </div>
          </div>
          </div>
           {anns.length > 0 && (
            <div className="hero-ann">
              {anns.map(a => (
                <EventChipCard key={a.id} a={a} onClick={() => onAnnClick(a)}/>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}

window.Home = Home;
