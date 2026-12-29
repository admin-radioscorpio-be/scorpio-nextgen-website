// programmas.jsx — Programs page

const SCHEDULE_API = 'https://public.radioscorpio.be/api/time/schema/list';
const NONSTOP_ID   = 25;
const DAY_ABBR     = { Maandag:'MA', Dinsdag:'DI', Woensdag:'WO', Donderdag:'DO', Vrijdag:'VR', Zaterdag:'ZA', Zondag:'ZO' };
const DAYS         = ['MA','DI','WO','DO','VR','ZA','ZO'];
const MONTHS_NL    = ['jan','feb','mrt','apr','mei','jun','jul','aug','sep','okt','nov','dec'];

// On-location live broadcasts come straight from the schedule API's `isLive` flag now.
const LIVE_COLOR = '#e6283f';

// The year-end specials ("Jazztown - beste van 2026", "De Beste 106 van 2026 (heruitzending)") are marked with a blue highlighter.
const BEST_COLOR = '#1fe0ff';
const BEST_NAME  = /- beste van \d{4}$|^de beste 106 van \d{4}/i;
const BESTE106_NAME = /^de beste 106 van \d{4}/i;

// "Week 47 · 16 — 22 nov 2026", with the month and year of the Monday as well when they differ.
function fmtWeekLabel(details, nav) {
  if (!details.length || !nav.thisweekstart) return '';
  const day    = 86400000;
  const monday = new Date(nav.thisweekstart * 1000);
  const sunday = new Date(+monday + 6 * day);
  // ISO week number: the week belongs to the year of its Thursday
  const thursday = new Date(+monday + 3 * day);
  const weekNum  = Math.floor((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / (7 * day)) + 1;

  const sameYear  = monday.getUTCFullYear() === sunday.getUTCFullYear();
  const sameMonth = monday.getUTCMonth() === sunday.getUTCMonth();
  const from = [monday.getUTCDate(), !sameMonth && MONTHS_NL[monday.getUTCMonth()], !sameYear && monday.getUTCFullYear()];
  const to   = [sunday.getUTCDate(), MONTHS_NL[sunday.getUTCMonth()], sunday.getUTCFullYear()];
  return `Week ${weekNum} · ${from.filter(Boolean).join(' ')} — ${to.join(' ')}`;
}

function toMins(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }

// Rooster layout. `rows` are the moments a block starts or ends (minutes), `heights` the pixels
// between them. It starts at 1 minute = 1 px and squeezes the rows (mostly the long nights) as far
// as possible, while equal durations keep the same height and a longer block stays visibly higher.
// The long block that opens the day (usually Non-stop) is left out of that, so the shows move up.
const MIN_ROW   = 26;
const MIN_FIRST = 44;
const NIGHT     = 360;
const MIN_STEP  = 12;

function buildRooster(allBlocks) {
  const blocks = [];
  DAYS.forEach(d => {
    const day = allBlocks.filter(b => b.day === d)
      .map(b => ({ ...b, from: toMins(b.start), to: toMins(b.end) }))
      .sort((a, z) => a.from - z.from);
    day.forEach((b, i) => {
      if (b.to <= b.from) b.to = 1440;                      // until (or past) midnight
      if (day[i + 1]) b.to = Math.min(b.to, day[i + 1].from); // never on top of the next one
      if (b.to > b.from) blocks.push(b);
    });
  });

  const times   = [...new Set(blocks.flatMap(b => [b.from, b.to]))].sort((a, z) => a - z);
  const rows    = times.slice(0, -1);
  const heights = rows.map((t, i) => times[i + 1] - t);
  blocks.forEach(b => { b.row = times.indexOf(b.from); b.rowEnd = times.indexOf(b.to); });

  const spans = [...new Map(blocks.map(b => [`${b.row}_${b.rowEnd}`, b])).values()]
    .filter(b => b.from > 0 || b.to < NIGHT)
    .sort((a, z) => (a.to - a.from) - (z.to - z.from));
  const height = b => heights.slice(b.row, b.rowEnd).reduce((sum, h) => sum + h, 0);
  const isClear = () => spans.every((b, i) => {
    if (i === 0) return true;
    const prev = spans[i - 1];
    const diff = height(b) - height(prev);
    const longer = (b.to - b.from) - (prev.to - prev.from);
    return longer === 0 ? diff === 0 : diff >= Math.min(MIN_STEP, longer);
  });

  // Squeeze one row, or two together (two blocks of the same duration can need that).
  const byLength = rows.map((_, i) => i).sort((a, z) => heights[z] - heights[a]);
  const moves = byLength.map(i => [i]);
  byLength.forEach((i, n) => byLength.slice(n + 1).forEach(j => moves.push([i, j])));
  for (let step = 256; step >= 1; step /= 2) {
    moves.forEach(move => {
      while (move.every(i => heights[i] - step >= (i === 0 ? MIN_FIRST : MIN_ROW))) {
        move.forEach(i => { heights[i] -= step; });
        if (!isClear()) { move.forEach(i => { heights[i] += step; }); break; }
      }
    });
  }
  return { blocks, rows, heights };
}

function useSchedule(startDate) {
  const [schedule, setSchedule] = React.useState(null);
  const [loading, setLoading]   = React.useState(true);
  const [error, setError]       = React.useState(null);

  React.useEffect(() => {
    setLoading(true);
    setError(null);
    const body = startDate ? JSON.stringify({ startlistdate: startDate }) : '{}';
    fetch(SCHEDULE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
      .then(r => r.json())
      .then(json => {
        const details = json?.programmatielijn?.details ?? [];
        const nav     = json?.programmatielijn?.navigatie?.navigatieblok ?? {};

        // Day abbreviation → date string (dd/mm)
        const datesByDay = {};
        details.forEach(col => {
          const c = col.programmatiecolumn;
          datesByDay[DAY_ABBR[c.day] ?? c.day] = c.date;
        });

        // Flatten all blocks
        const allBlocks = [];
        details.forEach(col => {
          const c        = col.programmatiecolumn;
          const dayShort = DAY_ABBR[c.day] ?? c.day;
          c.blokken.forEach(blok => {
            const b = blok.programmatieblok;
            allBlocks.push({
              id:        b.id,
              showid:    b.showid,
              name:      b.showName,
              day:       dayShort,
              dayFull:   c.day,
              date:      c.date,
              start:     b.startClockCalc,
              end:       b.endClockCalc,
              time:      `${b.startClockCalc}–${b.endClockCalc}`,
              imageURL:  b.imageURL || '',
              linkURL:   b.linkURL  || '',
              isNonstop: b.showid === NONSTOP_ID,
              isLive:    b.isLive === 1,
              isBest:    BEST_NAME.test((b.showName || '').trim()),
              genres:    b.genres || [],
            });
          });
        });

        // Grid: unique shows (first occurrence per showid)
        const seenIds = new Set();
        const uniqueShows = [];
        allBlocks.forEach(b => {
          if (!seenIds.has(b.showid)) {
            seenIds.add(b.showid);
            uniqueShows.push(b);
          }
        });

        const allGenres = json?.programmatielijn?.allGenres ?? [];

        setSchedule({ allBlocks, rooster: buildRooster(allBlocks), uniqueShows, allGenres, datesByDay, nav,
                      weekLabel: fmtWeekLabel(details, nav) });
        setLoading(false);
      })
      .catch(e => { setError(e.message); setLoading(false); });
  }, [startDate]);

  return { schedule, loading, error };
}

// ─────────────────────────────────────────────────────────────────────────────

function Programmas({ setRoute, navigate, hashParam, setOdTarget }) {
  const [genre, setGenre]           = React.useState('Alles');
  const [view, setView]             = React.useState('lijst');
  const [hoveredGroup, setHovered]  = React.useState(null);
  const [startDate, setStartDate]   = React.useState(hashParam || null);
  const { schedule, loading, error } = useSchedule(startDate);

  // Sync startDate when browser back/forward changes hashParam
  // Must be before any early returns to satisfy React's rules of hooks
  React.useEffect(() => {
    setStartDate(hashParam || null);
  }, [hashParam]);

  // De Beste 106 is broadcast as Non-stop, but has its own page.
  function openProgramme(p) {
    if (BESTE106_NAME.test(p.name.trim())) navigate('beste106');
    else navigate('ondemand', String(p.showid));
  }

  // Only show full-page spinner on the very first load (no data yet)
  if (loading && !schedule) return (
    <div style={{ padding:'120px 0', textAlign:'center', color:'var(--mute)' }}>
      Programma laden…
    </div>
  );

  if (error && !schedule) return (
    <div style={{ padding:'120px 0', textAlign:'center', color:'var(--mute)' }}>
      Kon programma niet laden.
    </div>
  );

  // During week navigation: loading=true but schedule still holds the previous week's data
  const isRefreshing = loading && !!schedule;

  const { allBlocks, rooster, uniqueShows, allGenres, datesByDay, nav, weekLabel } = schedule;

  const genreChips = ['Alles', ...allGenres];
  const hasLiveSlots = allBlocks.some(p => p.isLive);
  const hasBestSlots = allBlocks.some(p => p.isBest);

  // Shared nav button style
  const navBtnStyle = (enabled) => ({
    background: 'none', border: 'none', color: 'inherit', lineHeight: 1,
    fontSize: 18, padding: '2px 10px',
    cursor: enabled && !isRefreshing ? 'pointer' : 'not-allowed',
    opacity: enabled && !isRefreshing ? 1 : 0.3,
  });

  function goWeek(dateStr) {
    if (dateStr && !isRefreshing) {
      setStartDate(dateStr);
      const newHash = `#/programmas/${dateStr}`;
      if (window.location.hash !== newHash) history.pushState(null, '', newHash);
    }
  }

  // Lijst: blocks sorted by day order then time, filtered by genre
  const dayOrder = Object.fromEntries(DAYS.map((d, i) => [d, i]));
  const listBlocks = (genre === 'Alles' ? allBlocks : allBlocks.filter(p => p.genres.includes(genre)))
    .sort((a, b) => dayOrder[a.day] - dayOrder[b.day] || a.start.localeCompare(b.start));

  return (
    <>
      <section data-screen-label="02 Programmas — Header">
        <div className="page-hd">
          <div>
            <div className="crumb">/ Programma's · {weekLabel}</div>
            <h1>
              168 uur,<br/>
              <span style={{color:'var(--mute)'}}>20+ stemmen.</span>
            </h1>
          </div>
          <div className="aside">
            // Gids<br/>
            <b>{uniqueShows.length} programma's</b>
            <span style={{display:'block', marginTop:14, color:'var(--mute)'}}>
              Filter, blader, ontdek.
            </span>
            {hasLiveSlots && (
              <span style={{display:'flex', alignItems:'center', gap:6, marginTop:10, color:LIVE_COLOR, fontWeight:700}}>
                <span className="dot pulse" style={{background:LIVE_COLOR}}/> live op locatie
              </span>
            )}
            {hasBestSlots && (
              <span style={{display:'block', marginTop:10, fontWeight:700}}>
                <span style={{background:BEST_COLOR, color:'var(--ink)', padding:'2px 6px'}}>het beste van het jaar</span>
              </span>
            )}
          </div>
        </div>

        {/* Genre chips — wrapping, rooster/lijst toggle pinned to its own row */}
        <div className="chips" style={{flexWrap:'wrap', rowGap:6}}>
          {genreChips.map(g => (
            <button key={g}
                    className={"chip" + (genre === g ? ' is-active' : '')}
                    onClick={() => setGenre(g)}>
              {g}
            </button>
          ))}
          <div style={{width:'100%', display:'flex', justifyContent:'flex-end', marginTop:2}}>
            {['rooster','lijst'].map(v => (
              <button key={v}
                      className={"chip" + (view === v ? ' is-active' : '')}
                      onClick={() => setView(v)}>
                {v}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="shell" data-screen-label="02 Programmas — Content" style={{paddingTop:0}}>

        {/* Week navigation — shared for both rooster and lijst ───────── */}
        <div style={{display:'flex', alignItems:'center', justifyContent:'space-between',
                     borderTop:'1px solid var(--ink)', background:'var(--ink)', color:'var(--paper)',
                     padding:'4px 8px'}}>
          <button style={navBtnStyle(!!nav?.prevweekmondaystr)}
                  onClick={() => goWeek(nav?.prevweekmondaystr)}>
            «
          </button>
          <span style={{fontSize:11, opacity: isRefreshing ? 0.4 : 0.55,
                        letterSpacing:'0.08em', textTransform:'uppercase', transition:'opacity 0.15s'}}>
            {weekLabel}
          </span>
          <button style={navBtnStyle(!!nav?.nextweekmondaystr)}
                  onClick={() => goWeek(nav?.nextweekmondaystr)}>
            »
          </button>
        </div>

        {/* Content fades slightly while a new week is loading ───────── */}
        <div style={{opacity: isRefreshing ? 0.45 : 1, transition:'opacity 0.15s', pointerEvents: isRefreshing ? 'none' : 'auto'}}>

        {/* Lijst view ─────────────────────────────────────── */}
        {view === 'lijst' && (
          <div style={{borderTop:'1px solid var(--ink)'}}>
            {listBlocks.map((p, i) => {
              const live = p.isLive;
              return (
                <div key={p.id} className="prog-row"
                     style={{cursor: 'pointer', ...(live || p.isBest ? {borderLeft:`4px solid ${live ? LIVE_COLOR : BEST_COLOR}`} : {})}}
                     onClick={() => openProgramme(p)}>
                  <span className="day">{p.day}</span>
                  <span className="time">{p.time}</span>
                  <div>
                    <div className="name">
                      {live && <span className="dot pulse" style={{background:LIVE_COLOR, marginRight:8}}/>}
                      {p.isBest ? <span style={{background:BEST_COLOR, color:'var(--ink)', padding:'0 6px', boxDecorationBreak:'clone', WebkitBoxDecorationBreak:'clone'}}>{p.name}</span> : p.name}
                    </div>
                    <div className="prog-row-dj" style={{marginTop:4, color:'var(--mute)'}}>
                      {p.date}
                      {live && <span style={{color:LIVE_COLOR, fontWeight:700, marginLeft:8}}>· live op locatie</span>}
                    </div>
                  </div>
                  <span className="gen">{p.genres.length ? p.genres.join(', ') : '—'}</span>
                  <span className="arr">→</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Rooster view ────────────────────────────────────── */}
        {view === 'rooster' && (() => {
          const { blocks, rows, heights } = rooster;
          const clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
          // Grid line 1 is the header, so row i sits on line i + 2.
          const place = (col, from, to) => ({ gridColumn: col, gridRow: `${from + 2} / ${to + 2}`, minHeight: 0 });
          const inBlock = (d, i) => blocks.some(b => b.day === d && b.row <= i && i < b.rowEnd);
          return (
            <div className="tg-wrap">
              <div className="tg" style={{gridTemplateRows: `auto ${heights.map(h => `${h}px`).join(' ')}`}}>
                <div className="h">/ tijd</div>
                {DAYS.map(d => (
                  <div key={d} className="h day">
                    <span>{d}</span>
                    {datesByDay?.[d] && <span style={{display:'block', fontSize:10, fontWeight:400, opacity:0.6, marginTop:2}}>{datesByDay[d]}</span>}
                  </div>
                ))}
                {rows.map((t, i) => (
                  <React.Fragment key={t}>
                    <div className="t" style={place(1, i, i + 1)}>
                      {clock(t)}
                    </div>
                    {DAYS.map((d, di) => !inBlock(d, i) && (
                      <div key={d} className="cell" style={{...place(di + 2, i, i + 1), cursor:'default'}}>
                        <span style={{color:'var(--mute)', fontWeight:400}}>—</span>
                      </div>
                    ))}
                  </React.Fragment>
                ))}
                {blocks.map(b => {
                  const isHovered   = hoveredGroup === b.id;
                  const genreActive = genre !== 'Alles';
                  const isMatch     = genreActive && b.genres.includes(genre);
                  const isDim       = genreActive && !b.genres.includes(genre);
                  return (
                    <div key={b.id} className="cell"
                         title={`${b.name} · ${b.start}–${b.end}${b.isLive ? ' · live op locatie' : ''}`}
                         style={{
                           ...place(DAYS.indexOf(b.day) + 2, b.row, b.rowEnd),
                           cursor: 'pointer',
                           ...(isHovered  ? {background:'var(--ink)', color:'var(--accent)'} : {}),
                           ...(!isHovered && isMatch ? {background:'var(--accent)', color:'var(--ink)'} : {}),
                           ...(!isHovered && isDim   ? {opacity:0.2} : {}),
                           ...(!isHovered && b.isBest ? {background:BEST_COLOR, color:'var(--ink)'} : {}),
                           ...(!isHovered && b.isLive ? {background:LIVE_COLOR, color:'#f4f2ec'} : {}),
                         }}
                         onMouseEnter={() => setHovered(b.id)}
                         onMouseLeave={() => setHovered(null)}
                         onClick={() => openProgramme(b)}>
                      {b.isLive && <span className="dot pulse" style={{background:'#f4f2ec', marginRight:6}}/>}{b.name}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        </div>{/* end opacity wrapper */}

        {/* Spotlight bar ─────────────────────────────────── */}
        <div style={{
          marginTop:64, marginBottom:64,
          border:'1px solid var(--ink)',
          display:'grid', gridTemplateColumns:'1fr 1.4fr',
          background:'var(--ink)', color:'var(--paper)',
        }}>
          <div style={{padding:'48px 40px', borderRight:'1px solid var(--paper)'}}>
            <div className="eyebrow" style={{color:'var(--accent)', marginBottom:14}}>// In de schijnwerper</div>
            <h3 style={{fontSize:54, lineHeight:0.9, marginBottom:18}}>
              Word DJ<br/>bij Scorpio.
            </h3>
            <p style={{fontSize:14, color:'rgba(244,242,236,0.65)', maxWidth:340, marginBottom:24}}>
              We zoeken doorlopend nieuwe stemmen voor onze antenne. Niet de juiste
              stem? Mixen, monteren, opnemen, schrijven — er is altijd plek.
            </p>
            <button className="play-cta" style={{borderColor:'var(--accent)'}} onClick={() => navigate('vrijwilliger')}>
              <span className="ico"><Ic.arrow/></span>
              Schrijf je in
            </button>
          </div>
          <div style={{padding:'48px 40px', display:'grid', gridTemplateColumns:'1fr 1fr', gap:32, alignContent:'center'}}>
            {[
              ['72',  'vrijwilligers achter de knoppen'],
              ['46',  'jaar onafhankelijke radio'],
              ['168', 'uur uitzending per week'],
              ['0',   'reclameblokken'],
            ].map(([n, t]) => (
              <div key={t}>
                <div style={{fontFamily:'Archivo', fontWeight:900, fontSize:88, lineHeight:0.85, letterSpacing:'-0.05em'}}>{n}</div>
                <div className="eyebrow" style={{color:'rgba(244,242,236,0.6)', marginTop:8}}>{t}</div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}

window.Programmas = Programmas;
