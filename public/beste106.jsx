// beste106.jsx — De Beste 106: jaarlijkse albumselectie

const BESTE106_API = 'https://public.radioscorpio.be/api/beste106';

function alSource(url) {
  if (!url) return '';
  try {
    const h = new URL(url).hostname.replace('www.', '');
    if (h.includes('discogs'))   return 'Discogs';
    if (h.includes('bandcamp'))  return 'Bandcamp';
    if (h.includes('spotify'))   return 'Spotify';
    if (h.includes('youtube'))   return 'YouTube';
    if (h.includes('wikipedia')) return 'Wikipedia';
    return h;
  } catch { return ''; }
}

function useBeste106(initialParam) {
  const [lists, setLists]               = React.useState([]);
  const [currentId, setCurrentId]       = React.useState(null);
  const [edition, setEdition]           = React.useState(null);
  const [listsLoading, setListsLoading] = React.useState(true);
  const [edLoading, setEdLoading]       = React.useState(false);
  const [error, setError]               = React.useState(null);

  React.useEffect(() => {
    fetch(`${BESTE106_API}/list`)
      .then(r => r.json())
      .then(data => {
        const ls = data.lists ?? [];
        setLists(ls);
        const fromHash = initialParam ? ls.find(l => String(l.id) === String(initialParam)) : null;
        setCurrentId(fromHash ? fromHash.id : (ls.length > 0 ? ls[0].id : null));
        setListsLoading(false);
      })
      .catch(e => { setError(e.message); setListsLoading(false); });
  }, []);

  React.useEffect(() => {
    if (!currentId) return;
    setEdLoading(true);
    setEdition(null);
    fetch(`${BESTE106_API}/list/${currentId}`)
      .then(r => r.json())
      .then(data => { setEdition(data); setEdLoading(false); })
      .catch(e => { setError(e.message); setEdLoading(false); });
  }, [currentId]);

  // Live: the player's WebSocket says a list changed (an album was added during the
  // broadcast). Reload quietly, without "Laden…", after a short random delay so not
  // every listener asks the API in the same second. Mark the new positions a moment.
  const [fresh, setFresh] = React.useState(() => new Set());
  const currentRef = React.useRef(currentId);
  currentRef.current = currentId;
  const editionRef = React.useRef(edition);
  editionRef.current = edition;

  React.useEffect(() => {
    let timer = null, clearTimer = null;
    const onUpdate = (e) => {
      const listId = e.detail?.listId;
      clearTimeout(timer);
      timer = setTimeout(() => {
        fetch(`${BESTE106_API}/list`)
          .then(r => r.json()).then(data => { if (data.lists) setLists(data.lists); })
          .catch(() => {});
        const id = currentRef.current;
        if (!id || (listId && String(listId) !== String(id))) return;
        fetch(`${BESTE106_API}/list/${id}`)
          .then(r => r.json())
          .then(data => {
            if (currentRef.current !== id || !Array.isArray(data?.albums)) return;
            const before = new Set((editionRef.current?.albums ?? []).map(a => a.position));
            setFresh(new Set(data.albums.map(a => a.position).filter(p => !before.has(p))));
            setEdition(data);
            clearTimeout(clearTimer);
            clearTimer = setTimeout(() => setFresh(new Set()), 6000);
          })
          .catch(() => {});
      }, 500 + Math.random() * 2500);
    };
    window.addEventListener('beste106-update', onUpdate);
    return () => {
      window.removeEventListener('beste106-update', onUpdate);
      clearTimeout(timer);
      clearTimeout(clearTimer);
    };
  }, []);

  return { lists, currentId, setCurrentId, edition, listsLoading, edLoading, error, fresh };
}

function Beste106({ navigate, hashParam }) {
  const { lists, currentId, setCurrentId, edition, listsLoading, edLoading, error, fresh } = useBeste106(hashParam);

  // Sync when browser back/forward or top-nav menu click changes the hash
  const selfNav = React.useRef(false);
  React.useEffect(() => {
    if (!lists.length) return;
    if (selfNav.current) { selfNav.current = false; return; }
    if (!hashParam) {
      setCurrentId(lists[0]?.id ?? null);
    } else {
      const match = lists.find(l => String(l.id) === String(hashParam));
      if (match && match.id !== currentId) setCurrentId(match.id);
    }
  }, [hashParam]);

  const listRef = React.useRef(null);
  const go = (id, scrollToList) => {
    selfNav.current = true;
    setCurrentId(id);
    navigate('beste106', String(id));
    if (scrollToList && listRef.current) {
      const y = listRef.current.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top: y, behavior: 'smooth' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const idx   = lists.findIndex(e => e.id === currentId);
  const newer = idx > 0 ? lists[idx - 1] : null;
  const older = idx >= 0 && idx < lists.length - 1 ? lists[idx + 1] : null;

  const tones = ['t-ink', 't-accent', 't-paper'];
  const albums = edition?.albums ?? [];
  const topCovers = albums.filter(a => a.position <= 3);
  const half = Math.ceil(albums.length / 2);
  const cols  = [albums.slice(0, half), albums.slice(half)];

  const Cover = (a, i) => {
    const url = a.artist_page_url;
    const inner = (
      <>
        <div className={"al-cover-art " + tones[i % 3]}>
          <span className="tag">#{String(a.position).padStart(3, '0')} · Album van het jaar</span>
          {a.artwork_url
            ? <img src={a.artwork_url} alt={a.album}
                   style={{width:'100%', height:'100%', objectFit:'cover'}}/>
            : <span className="ph">[ Hoes ]</span>
          }
        </div>
        <div className="al-cover-cap">
          <div className="who">
            <div className="artist">{a.artist}</div>
            <div className="title">{a.album}</div>
          </div>
          {url && <span className="src">{alSource(url)} <Ic.arrow/></span>}
        </div>
      </>
    );
    return url
      ? <a key={i} className={"al-cover" + (fresh.has(a.position) ? " is-fresh" : "")} href={url} target="_blank" rel="noopener noreferrer">{inner}</a>
      : <div key={i} className={"al-cover" + (fresh.has(a.position) ? " is-fresh" : "")}>{inner}</div>;
  };

  const Album = (a, n) => {
    const url = a.artist_page_url;
    const inner = (
      <>
        <span className="num">{String(a.position).padStart(3, '0')}</span>
        <div className="who">
          <div className="artist">{a.artist}</div>
          <div className="title">{a.album}</div>
        </div>
        {url && <span className="src">{alSource(url)} <Ic.arrow/></span>}
      </>
    );
    const cls = "al-track b106-album" + (a.position <= 3 ? " is-podium" : "") + (fresh.has(a.position) ? " is-fresh" : "");
    return url
      ? <a key={n} data-trk={n} className={cls} href={url} target="_blank" rel="noopener noreferrer">{inner}</a>
      : <div key={n} data-trk={n} className={cls}>{inner}</div>;
  };

  if (listsLoading) {
    return (
      <section className="shell" style={{padding:'120px 24px 80px', minHeight:'60vh'}}>
        <div className="crumb">/ Beste 106</div>
        <h1 style={{marginTop:14, color:'var(--mute)'}}>Laden…</h1>
      </section>
    );
  }

  if (error) {
    return (
      <section className="shell" style={{padding:'120px 24px 80px', minHeight:'60vh'}}>
        <div className="crumb">/ Beste 106</div>
        <h1 style={{marginTop:14}}>Kon data niet laden</h1>
        <p style={{color:'var(--mute)', marginTop:16}}>{error}</p>
      </section>
    );
  }

  const ed = lists.find(l => l.id === currentId);
  if (!ed) return null;

  // The newest list while it's still being revealed (the countdown on air, #106 → #001):
  // an announcement with the list's description, which the editors set in my.scorpio.
  const total    = albums.length;
  const building = !edLoading && idx === 0 && total < 106;
  const statText = edLoading ? '…'
                 : total === 0 ? 'Binnenkort'
                 : building ? `${total} / 106 albums` : `${total} albums`;

  return (
    <>
      {/* MASTHEAD ─────────────────────────────────────────── */}
      <section className="al-mast b106-mast" data-screen-label="Beste 106 — Masthead">
        <div className="inner">
          <div>
            <div className="al-eyebrow">
              <span className="dot pulse"/> Jaarlijkse selectie · 106 platen van het jaar
            </div>
            <h1>De Beste<span className="b106-num"> 106</span></h1>
            <p className="al-intro">
              De <b>Beste 106</b> is onze jaarlijkse balans: honderdzes platen die het jaar
              bepaalden, gekozen door de Scorpio-vrijwilligers en uitgezonden in een volledige
              eindejaarsmarathon — van #106 tot de plaat van het jaar op #001.
              Klik op een album voor audio / video / disco.
            </p>
          </div>

          <div className="al-current b106-current">
            <div className="b106-yr">{ed.year}</div>
            <div className="stat">
              <span>{statText}</span>
            </div>
            <div className="al-step">
              <button onClick={() => older && go(older.id)} disabled={!older}>
                <Ic.arrow style={{transform:'rotate(180deg)'}}/> Ouder
              </button>
              <button onClick={() => newer && go(newer.id)} disabled={!newer}>
                Nieuwer <Ic.arrow/>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* YEAR SWITCHER ────────────────────────────────────── */}
      <div className="shell" style={{padding:0}}>
        <div className="al-editions">
          <span className="al-edchip label">/ Jaargangen</span>
          {lists.map(e => (
            <button key={e.id}
                    className={"al-edchip" + (e.id === currentId ? ' is-active' : '')}
                    onClick={() => go(e.id)}>
              {e.year}
            </button>
          ))}
        </div>
      </div>

      <main className="shell" style={{paddingTop:0, paddingBottom:64}}>

        {edLoading ? (
          <div style={{padding:'64px 0', textAlign:'center', color:'var(--mute)'}}>Laden…</div>
        ) : (
          <>
            {/* ANNOUNCEMENT, while the newest list is incomplete ─── */}
            {building && (
              <div className="b106-announce" data-screen-label="Beste 106 — Aankondiging">
                <div className="b106-announce-eyebrow">
                  <span className="dot pulse"/>
                  {total === 0 ? ` De lijst van ${ed.year} komt eraan` : ` Live · ${total} van 106 albums bekend`}
                </div>
                <p>
                  {ed.description
                    || (total === 0
                        ? `De Beste 106 van ${ed.year} wordt hier binnenkort bekendgemaakt.`
                        : 'De lijst groeit tijdens de uitzending, van #106 naar #001. Kom straks terug voor de rest.')}
                </p>
              </div>
            )}

            {/* TOP COVERS ──────────────────────────────────── */}
            <div className="al-covers" data-screen-label="Beste 106 — Podium">
              {topCovers.map((c, i) => Cover(c, i))}
            </div>

            {/* THE LIST ────────────────────────────────────── */}
            {total > 0 && <div ref={listRef}>
              <SectHd num={ed.year}
                       title={<>De lijst<br/><span style={{color:'var(--mute)'}}>{building ? `${total} van 106` : '106'} albums · {ed.year}</span></>}/>
              <div className="al-list b106-list" style={{marginTop:-24}} data-screen-label="Beste 106 — Albumlijst">
                {cols.map((col, ci) => (
                  <div className="col" key={ci}>
                    {col.map((a, i) => Album(a, ci === 0 ? i : half + i))}
                  </div>
                ))}
              </div>
            </div>}
          </>
        )}

        {/* ARCHIVE ─────────────────────────────────────────── */}
        <div data-screen-label="Beste 106 — Archief">
          <SectHd num="//" title="Vorige jaargangen"/>
          <div className="al-arch-grid" style={{marginTop:-24, marginBottom:64}}>
            {lists.map(e => (
              <div key={e.id}
                   className={"al-arch" + (e.id === currentId ? ' is-active' : '')}
                   onClick={() => go(e.id, true)}>
                <div className="al-arch-sw">
                  {[0,1,2].map(i => <span key={i} className={['s-ink','s-accent','s-paper'][i]}/>)}
                </div>
                <div className="mo b106-arch-yr">{e.year}</div>
                <div className="al-arch-foot">
                  <span>106 albums</span>
                  <span className="go">{e.id === currentId ? 'Nu' : 'Bekijk →'}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

      </main>
    </>
  );
}

window.Beste106 = Beste106;
