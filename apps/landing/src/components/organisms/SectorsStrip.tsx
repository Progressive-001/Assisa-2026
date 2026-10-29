import ArrowIcon from '../atoms/ArrowIcon'

// Sectors from the PRD roadmap: banking is the first pilot; the rest are later phases.
const SECTORS = ['Insurance', 'Healthcare', 'Telecom', 'Government', 'Utilities', 'Education']

export default function SectorsStrip() {
  return (
    <div className="sectors" aria-label="Who Assista is for">
      <div className="wrap sectors-in">
        <p className="sectors-label">One assisted-service layer for every institution that runs on forms</p>
        <ul className="sectors-list">
          <li className="is-first">Banking <span>First pilot</span></li>
          <li className="sectors-next" aria-hidden="true">Next <ArrowIcon /></li>
          {SECTORS.map((sector) => (
            <li key={sector}>{sector}</li>
          ))}
        </ul>
      </div>
    </div>
  )
}
