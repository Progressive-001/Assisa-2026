import { useStore } from '../../app/store'
import { hourlyToday, nairaShort, outcomesToday, todayImpact, type Filter } from '../../features/case/caseList'
import { naira, spanWords } from '../../features/case/caseWords'
import ArrowIcon from '../atoms/ArrowIcon'
import HourChart from '../molecules/HourChart'
import ShareRing from '../molecules/ShareRing'
import OutcomeBars from '../molecules/OutcomeBars'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// "Today's impact", the number a bank remembers: the money Assisa returned to customers today, one
// line of how, the share she solved without a person, and the day hour by hour.
export default function TodayImpact({ now, loading, examples, onPick }: { now: number; loading: boolean; examples: boolean; onPick: (f: Filter) => void }) {
  const { requests } = useStore()
  const t = todayImpact(requests, now, examples)
  const hours = hourlyToday(requests, now, examples)
  const facts = [
    plural(t.cases, 'case', 'cases'),
    `${t.alone} solved by Assisa alone`,
    ...(t.median !== undefined ? [`${spanWords(t.median)} median to solve`] : []),
  ]
  return (
    <section className="impact" aria-labelledby="impact-title">
      <div className="dash-sec-head">
        <h2 id="impact-title">Today’s impact</h2>
        <button type="button" className="link" onClick={() => onPick('solved')}>
          Solved cases <ArrowIcon />
        </button>
      </div>
      <div className="impact-card">
        <div className="impact-top">
          <div className="impact-lead">
            {loading ? (
              <span className="shimmer impact-shimmer" aria-label="Loading" />
            ) : (
              <p className={`impact-figure${t.returned ? '' : ' is-zero'}`}>
                <b title={`${naira(t.returned)} refunded or reversed today`}>{nairaShort(t.returned)}</b>
                <span>returned to customers today</span>
              </p>
            )}
            <p className="impact-line">
              {facts.map((f, i) => (
                <span key={f}>
                  {i > 0 && <i aria-hidden="true">·</i>}
                  {f}
                </span>
              ))}
            </p>
          </div>
          <ShareRing share={t.share} settled={t.alone + t.person} />
        </div>
        <HourChart hours={hours} />
        <OutcomeBars outcomes={outcomesToday(requests, now, examples)} />
      </div>
    </section>
  )
}
