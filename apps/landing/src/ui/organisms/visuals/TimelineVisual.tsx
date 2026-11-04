// Pilot page picture: about 11 weeks on one track. Two weeks to prepare, eight live, one to decide.

const WEEKS = Array.from({ length: 11 }, (_, i) => i + 1)

export default function TimelineVisual() {
  return (
    <div className="tlv" role="img" aria-label="Pilot timeline: weeks 1 to 2 set up, weeks 3 to 10 live with weekly reviews, week 11 decision">
      <div className="tlv-weeks" aria-hidden="true">
        {WEEKS.map((w) => <span key={w}>W{w}</span>)}
      </div>
      <div className="tlv-track" aria-hidden="true">
        <div className="tlv-seg is-prep"><b>Set up</b><span>Map, time, approve, train</span></div>
        <div className="tlv-seg is-live"><b>Live in 2–3 branches</b><span>Real customers, weekly reviews</span></div>
        <div className="tlv-seg is-decide"><b>Decide</b></div>
        <span className="tlv-head" />
      </div>
      <div className="tlv-marks" aria-hidden="true">
        {WEEKS.map((w) => (
          <span key={w} className={w === 2 ? 'is-base' : w >= 3 && w <= 10 ? 'is-review' : w === 11 ? 'is-report' : ''} style={{ ['--i' as string]: w }}>
            <i />
          </span>
        ))}
      </div>
      <div className="tlv-legend" aria-hidden="true">
        <span><i className="is-base" />Baseline timed</span>
        <span><i className="is-review" />Weekly review</span>
        <span><i className="is-report" />Written decision</span>
      </div>
    </div>
  )
}
