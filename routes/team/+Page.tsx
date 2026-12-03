import type { JSX } from 'react'
import {
  TEAM_GROUPS,
  TEAM_HEADING,
  TEAM_LEADERSHIP,
  TEAM_LEDE,
  teamInitials,
  type TeamGroup,
  type TeamSeat,
} from '../../content/team'
import '../../renderer/content.css'
import './team.css'

function SeatCard({ seat, groupId }: { seat: TeamSeat; groupId: string }): JSX.Element {
  // Role seats (name null) show by role title alone; the medallion
  // carries the role's initials. Initials are decorative — the h3
  // names the seat — so the medallion hides from assistive tech.
  const display = seat.name ?? seat.role
  return (
    <article className="hues-content-card team-card">
      <span aria-hidden="true" className={`team-medallion team-medallion--${groupId}`}>
        {teamInitials(display)}
      </span>
      <div className="team-card__body">
        <h3 className="team-card__name">{display}</h3>
        {seat.name !== null && <p className="team-card__role">{seat.role}</p>}
        <p className="team-card__remit">{seat.remit}</p>
      </div>
    </article>
  )
}

function gridClass(group: TeamGroup): string {
  if (group.id === 'leadership') return 'team-grid team-grid--lead'
  if (group.seats.length === 1) return 'team-grid team-grid--single'
  if (group.seats.length <= 4) return 'team-grid team-grid--duo'
  return 'team-grid'
}

// Team (/team): the specialist team in hierarchy order — leadership
// first (an ordered list: tier order), then the eight groups. One
// responsive composition: a single column of tier groups on phones,
// card grids per group at and above 768px, leadership centered.
export default function Page(): JSX.Element {
  const groups: TeamGroup[] = [TEAM_LEADERSHIP, ...TEAM_GROUPS]
  return (
    <div className="c-page team">
      <div className="c-head">
        <h1 data-route-title className="c-title">
          {TEAM_HEADING}
        </h1>
        {TEAM_LEDE.map((paragraph) => (
          <p key={paragraph.slice(0, 24)} className="c-lede">
            {paragraph}
          </p>
        ))}
      </div>

      {groups.map((group) => {
        const List = group.id === 'leadership' ? 'ol' : 'ul'
        return (
          <section
            key={group.id}
            id={group.id}
            className="c-section team-group"
            aria-labelledby={`${group.id}-title`}
          >
            <h2 id={`${group.id}-title`} className="c-section__title team-group__title">
              {group.name}
            </h2>
            <p className="c-prose team-group__intro">{group.intro}</p>
            <List className={gridClass(group)}>
              {group.seats.map((seat) => (
                <li key={seat.name ?? seat.role}>
                  <SeatCard seat={seat} groupId={group.id} />
                </li>
              ))}
            </List>
          </section>
        )
      })}
    </div>
  )
}
