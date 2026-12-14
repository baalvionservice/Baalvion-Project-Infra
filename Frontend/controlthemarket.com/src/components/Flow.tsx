export function Flow() {
  return (
    <ol className="flow">
      <li><div className="card"><h3>Brand</h3><span className="muted">Submits a video brief and funds the campaign</span></div></li>
      <li><div className="card"><h3>Control The Market</h3><span className="muted">Reviews the brief, manages creators, checks content and views</span></div></li>
      <li><div className="card"><h3>Creators</h3><span className="muted">Join eligible campaigns from accounts they own</span></div></li>
      <li>
        <div className="four">
          {['Instagram', 'YouTube', 'Facebook', 'TikTok'].map((p) => <div className="card" key={p}><h3>{p}</h3></div>)}
        </div>
      </li>
      <li><div className="card"><h3>Public results</h3><span className="muted">Verified campaign views, with the date they were checked</span></div></li>
    </ol>
  );
}
