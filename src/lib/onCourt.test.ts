import { describe, expect, it } from 'vitest'
import { game, line } from '../test/fixtures'
import { clubScore, courtRows } from './onCourt'

const hou = { pro_team_id: 10, abbrev: 'HOU', name: 'Houston Rockets', score: 125 }
const sa = { pro_team_id: 24, abbrev: 'SA', name: 'San Antonio Spurs', score: 121 }
const mine = line({ player_id: 1, name: 'Amen Thompson', pro_team_id: 10, owner_team_id: 3, pts: 20 })
const mine2 = line({ player_id: 4, name: 'Jabari Smith', pro_team_id: 10, owner_team_id: 3, pts: 26 })
const theirs = line({ player_id: 2, name: 'Victor Wembanyama', pro_team_id: 24, owner_team_id: 5, pts: 25 })
const other = line({ player_id: 3, name: 'Someone Else', pro_team_id: 24, owner_team_id: 8, pts: 40 })

describe('courtRows', () => {
  it("lists yours and your rival's from the games that have started, scorers first", () => {
    const g = game({ id: 1, away: hou, home: sa, lines: [mine, theirs, other, mine2] })
    const later = game({ id: 2, status: 'scheduled', lines: [line({ player_id: 9, owner_team_id: 3 })] })
    const c = courtRows([g, later], 3, 5, new Map())
    expect(c.you.map((r) => r.name)).toEqual(['Jabari Smith', 'Amen Thompson'])
    expect(c.rival.map((r) => r.name)).toEqual(['Victor Wembanyama'])
  })

  it('keeps a player of yours whose club plays without him, after those who played', () => {
    const g = game({ id: 1, away: hou, home: sa, lines: [mine] })
    const fixture = [
      { player_id: 1, name: 'Amen Thompson', injury_status: 'ACTIVE', pro_team_id: 10 },
      { player_id: 7, name: 'Fred VanVleet', injury_status: 'OUT', pro_team_id: 10 },
      { player_id: 8, name: 'Reed Sheppard', injury_status: 'ACTIVE', pro_team_id: 10 },
    ]
    const c = courtRows([g], 3, null, new Map([[1, fixture]]))
    expect(c.you.map((r) => [r.name, r.line != null, r.out])).toEqual([
      ['Amen Thompson', true, false],
      ['Fred VanVleet', false, true],
      ['Reed Sheppard', false, false],
    ])
    expect(c.rival).toEqual([])
  })
})

describe('clubScore', () => {
  it("puts his club's points first", () => {
    const g = game({ id: 1, away: hou, home: sa, lines: [mine, theirs] })
    const c = courtRows([g], 3, 5, new Map())
    expect(clubScore(c.you[0])).toBe('HOU 125–121')
    expect(clubScore(c.rival[0])).toBe('SA 121–125')
  })
})
