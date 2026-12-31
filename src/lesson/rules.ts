import type { Kind } from './lesson'

/*
 * Games and tournaments whose published rules speak of the advanced functions, read in December 2026. Only rules that were
 * read at their source: a game without a published rule is not here. The texts are in the translations, under `adv.rules`.
 */
interface Rule {
  id: 'cs2' | 'cs2Events' | 'osu' | 'sf6' | 'evo' | 'macros' | 'vct'
  /** `risk`: the rule does not name the function, but may apply to it. */
  status: 'banned' | 'risk' | 'allowed'
  kinds: Kind[]
  source: string
}
const RULES: Rule[] = [
  { id: 'cs2', status: 'banned', kinds: ['socd', 'rs'], source: 'https://steamcommunity.com/games/CSGO/announcements/detail/6500469346429600837' },
  { id: 'cs2Events', status: 'banned', kinds: ['socd', 'rs'], source: 'https://pro.eslgaming.com/tour/2024/08/socd-use-prohibited-in-esl-pro-tour-events/' },
  { id: 'osu', status: 'banned', kinds: ['socd', 'rs', 'dks', 'mpt', 'mt', 'tgl', 'end'], source: 'https://osu.ppy.sh/wiki/en/Rules' },
  { id: 'sf6', status: 'banned', kinds: ['rs', 'dks', 'mpt'], source: 'https://cdn.esportsworldcup.com/resources/uploads/Street_Fighter_6_at_2026_Esports_World_Cup_Rulebook_7681407d17.pdf' },
  { id: 'evo', status: 'banned', kinds: ['dks', 'mpt', 'end'], source: 'https://evo.gg/rules' },
  { id: 'macros', status: 'risk', kinds: ['dks', 'mpt', 'end'], source: 'https://liquipedia.net/commons/images/b/b2/VCT_Pacific_-_SEA_Opens_2027_Competition_Ruleset.pdf' },
  { id: 'vct', status: 'allowed', kinds: ['socd', 'rs'], source: 'https://liquipedia.net/commons/images/b/b2/VCT_Pacific_-_SEA_Opens_2027_Competition_Ruleset.pdf' },
]
export const rulesOf = (kind: Kind) => RULES.filter((rule) => rule.kinds.includes(kind))
export type RuleId = Rule['id']
export type RuleStatus = Rule['status']
