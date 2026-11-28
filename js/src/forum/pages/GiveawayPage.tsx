import app from 'flarum/forum/app';
import Page from 'flarum/common/components/Page';
import type Mithril from 'mithril';
import { GwDetailSkeleton } from '../components/GwSkeleton';
import Button from 'flarum/common/components/Button';
import Link from 'flarum/common/components/Link';
import Icon from 'flarum/common/components/Icon';
import humanTime from 'flarum/common/helpers/humanTime';

import { showGiveaway, enterGiveaway, drawGiveaway, deleteGiveaway, claimGiveaway, saveGiveaway } from '../../common/api';
import type { Giveaway } from '../../common/api';
import { countdown, dateTime, phase } from '../../common/format';
import { winnerCount } from '../components/GiveawayCard';
import SponsorBanner from '../sponsors/SponsorBanner';
import ConsentBox from '../sponsors/ConsentBox';

export default class GiveawayPage extends Page {
  loading = true;
  entering = false;
  claiming = false;
  publishing = false;
  answer = '';
  giveaway: Giveaway | null = null;

  oninit(vnode: Mithril.Vnode) {
    super.oninit(vnode);
    this.load();
  }

  load() {
    const slug = m.route.param('slug');
    this.loading = true;
    showGiveaway(slug)
      .then((res) => {
        this.giveaway = res.data;
        app.setTitle(this.giveaway.title);
        this.loading = false;
        m.redraw();
      })
      .catch(() => {
        this.loading = false;
        m.redraw();
      });
  }

  enter() {
    const g = this.giveaway!;
    if (!app.session.user) {
      app.modal.show(() => import('flarum/forum/components/LogInModal'));
      return;
    }
    this.entering = true;
    enterGiveaway(g.id)
      .then((res) => {
        this.giveaway = res.data;
        this.entering = false;
        app.alerts.show({ type: 'success' }, app.translator.trans('ernestdefoe-giveaways.forum.enter_success'));
        m.redraw();
      })
      .catch(() => {
        this.entering = false;
        m.redraw();
      });
  }

  draw() {
    const g = this.giveaway!;
    if (!confirm(app.translator.trans('ernestdefoe-giveaways.forum.confirm_draw') as string)) return;
    drawGiveaway(g.id).then((res) => {
      this.giveaway = res.data;
      m.redraw();
    });
  }

  claim() {
    const g = this.giveaway!;
    // The skill-testing question is answered here, by the drawn winner, not by
    // every entrant at entry time.
    if (g.skillQuestion && !this.answer.trim()) {
      app.alerts.show({ type: 'error' }, app.translator.trans('ernestdefoe-giveaways.api.skill_answer_missing'));
      return;
    }
    this.claiming = true;
    claimGiveaway(g.id, this.answer.trim())
      .then((res) => {
        this.giveaway = res.data;
        this.claiming = false;
        this.answer = '';
        app.alerts.show({ type: 'success' }, app.translator.trans('ernestdefoe-giveaways.forum.claim_success'));
        m.redraw();
      })
      .catch(() => {
        this.claiming = false;
        m.redraw();
      });
  }

  publish() {
    const g = this.giveaway!;
    this.publishing = true;
    saveGiveaway({ publish: true }, g.id)
      .then((res) => {
        this.giveaway = res.data;
        app.alerts.show({ type: 'success' }, app.translator.trans('ernestdefoe-giveaways.forum.published'));
      })
      .finally(() => {
        this.publishing = false;
        m.redraw();
      });
  }

  participants() {
    app.modal.show(() => import('../components/ParticipantsModal'), { giveaway: this.giveaway });
  }

  edit() {
    app.modal.show(() => import('../components/GiveawayFormModal'), { giveaway: this.giveaway, onsave: () => this.load() });
  }

  remove() {
    const g = this.giveaway!;
    if (!confirm(app.translator.trans('ernestdefoe-giveaways.forum.confirm_delete') as string)) return;
    deleteGiveaway(g.id).then(() => m.route.set(app.route('giveaways.index')));
  }

  view(): Mithril.Children {
    if (this.loading)
      return (
        <div className="GiveawayPage container">
          <GwDetailSkeleton />
        </div>
      );
    const g = this.giveaway;
    if (!g) {
      return (
        <div className="GiveawayPage container">
          <p>{app.translator.trans('ernestdefoe-giveaways.forum.empty')}</p>
        </div>
      );
    }

    const p = phase(g);

    return (
      <div className="GiveawayPage">
        {this.hero(g, p)}

        <div className="container GiveawayPage-content">
          <div className="GiveawayPage-main">
            {this.draftNotice(g)}
            {this.winnerBanner(g)}
            {this.descriptionBlock(g)}
            {this.rulesBlock(g)}
            {!g.contest && this.requirementsBlock(g)}
            {this.winnersBlock(g)}
            {this.fairnessBlock(g)}
          </div>
          <aside className="GiveawayPage-side">
            {this.actionBox(g)}
            {g.canManage && this.manageBox(g)}
          </aside>
        </div>
      </div>
    );
  }

  /** Only its maker ever sees a draft, so this speaks to them. */
  draftNotice(g: Giveaway): Mithril.Children {
    if (g.status !== 'draft') return null;
    return (
      <section className="GiveawayPage-draftNotice">
        <Icon name="fas fa-eye-slash" />
        <p>{app.translator.trans('ernestdefoe-giveaways.forum.draft_notice')}</p>
        {g.canManage && (
          <Button className="Button Button--primary" icon="fas fa-paper-plane" loading={this.publishing} onclick={() => this.publish()}>
            {app.translator.trans('ernestdefoe-giveaways.forum.publish')}
          </Button>
        )}
      </section>
    );
  }

  winnerBanner(g: Giveaway): Mithril.Children {
    if (!g.iWon) return null;

    // A forfeited winner keeps the banner, so they are told what happened
    // rather than watching it silently disappear.
    if (g.myForfeited) {
      return (
        <section className="GiveawayPage-winnerBanner GiveawayPage-winnerBanner--forfeited">
          <div className="GiveawayPage-winnerBanner-head">
            <Icon name="fas fa-circle-exclamation" />
            <h2>{app.translator.trans('ernestdefoe-giveaways.forum.you_forfeited')}</h2>
          </div>
          <p>{app.translator.trans('ernestdefoe-giveaways.forum.you_forfeited_sub')}</p>
        </section>
      );
    }

    const claimed = !!g.myClaimedAt;
    return (
      <section className="GiveawayPage-winnerBanner">
        <div className="GiveawayPage-winnerBanner-head">
          <Icon name="fas fa-trophy" />
          <h2>{app.translator.trans('ernestdefoe-giveaways.forum.you_won')}</h2>
        </div>
        <p>{app.translator.trans('ernestdefoe-giveaways.forum.you_won_sub', { prize: g.prize })}</p>
        {this.claimArea(g, claimed)}
        {claimed && (g.myClaimLine || g.claimInstructions) ? (
          <div className="GiveawayPage-claimInstructions">
            <h4>{app.translator.trans('ernestdefoe-giveaways.forum.claim_next_steps')}</h4>
            {g.myClaimLine && (
              <div className="GiveawayPage-claimLine">
                <label>{app.translator.trans('ernestdefoe-giveaways.forum.your_prize')}</label>
                <code>{g.myClaimLine}</code>
              </div>
            )}
            {(g.claimInstructions || '').split('\n').map((l) => (l.trim() ? <p>{l}</p> : null))}
          </div>
        ) : null}
      </section>
    );
  }

  descriptionBlock(g: Giveaway): Mithril.Children {
    if (!g.descriptionHtml) return null;
    // Safe HTML from the forum's formatter, rendered server-side like a post.
    return (
      <section className="GiveawayPage-section">
        <h2>{app.translator.trans('ernestdefoe-giveaways.forum.description_label')}</h2>
        <div className="GiveawayPage-description GiveawayPage-richText">{m.trust(g.descriptionHtml)}</div>
      </section>
    );
  }

  /**
   * Official rules, in their own section rather than folded into the details
   * blurb: where contest law requires them they have to be published in full,
   * and they can run long. Formatted like a post.
   */
  rulesBlock(g: Giveaway): Mithril.Children {
    if (!g.rulesHtml && !g.skillQuestion) return null;
    return (
      <section className="GiveawayPage-section GiveawayPage-rules">
        <h2>
          <Icon name="fas fa-scroll" /> {app.translator.trans('ernestdefoe-giveaways.forum.rules_label')}
        </h2>
        {g.skillQuestion && (
          <div className="GiveawayPage-skillQuestion">
            <label>{app.translator.trans('ernestdefoe-giveaways.forum.skill_question_label')}</label>
            <p className="GiveawayPage-skillQuestion-q">{g.skillQuestion}</p>
            <p className="helpText">{app.translator.trans('ernestdefoe-giveaways.forum.skill_question_note')}</p>
            {g.skillAttempts > 0 && (
              <p className="helpText">{app.translator.trans('ernestdefoe-giveaways.forum.skill_attempts_note', { count: g.skillAttempts })}</p>
            )}
          </div>
        )}
        {g.rulesHtml && <div className="GiveawayPage-rulesBody GiveawayPage-richText">{m.trust(g.rulesHtml)}</div>}
      </section>
    );
  }

  requirementsBlock(g: Giveaway): Mithril.Children {
    const reqs: Mithril.Children[] = [];
    if (g.minPosts > 0)
      reqs.push(
        <li>
          <Icon name="fas fa-comment" /> {app.translator.trans('ernestdefoe-giveaways.forum.req_min_posts', { count: g.minPosts })}
        </li>
      );
    if (g.minAgeDays > 0)
      reqs.push(
        <li>
          <Icon name="fas fa-hourglass-half" /> {app.translator.trans('ernestdefoe-giveaways.forum.req_min_age', { count: g.minAgeDays })}
        </li>
      );

    return (
      <section className="GiveawayPage-section">
        <h2>{app.translator.trans('ernestdefoe-giveaways.forum.requirements_label')}</h2>
        <ul className="GiveawayPage-reqs">
          {reqs.length ? (
            reqs
          ) : (
            <li>
              <Icon name="fas fa-check" /> {app.translator.trans('ernestdefoe-giveaways.forum.no_requirements')}
            </li>
          )}
        </ul>
      </section>
    );
  }

  winnersBlock(g: Giveaway): Mithril.Children {
    if (g.status !== 'drawn') return null;
    const winners = g.winners || [];
    return (
      <section className="GiveawayPage-section">
        <h2>{app.translator.trans('ernestdefoe-giveaways.forum.winners_label')}</h2>
        {winners.length === 0 ? (
          <p>{app.translator.trans('ernestdefoe-giveaways.forum.no_winners')}</p>
        ) : (
          <ul className="GiveawayPage-winners">
            {winners.map((w) => (
              <li className={'GiveawayPage-winner' + (w.forfeited ? ' is-forfeited' : '')}>
                <span className="GiveawayPage-winner-pos">#{w.position}</span>
                {w.user ? (
                  <Link href={app.route('user', { username: w.user.username })} className="GiveawayPage-winner-user">
                    <img className="Avatar" src={w.user.avatarUrl || ''} alt="" />
                    <span>{w.user.displayName}</span>
                  </Link>
                ) : (
                  <span className="GiveawayPage-winner-user">—</span>
                )}
                <span className={'GiveawayPage-winner-claim' + (w.claimedAt ? ' is-claimed' : '')}>
                  {w.forfeited
                    ? [<Icon name="fas fa-rotate" />, ' ', app.translator.trans('ernestdefoe-giveaways.forum.winner_forfeited')]
                    : [
                        <Icon name={w.claimedAt ? 'fas fa-check-circle' : 'far fa-clock'} />,
                        ' ',
                        w.claimedAt
                          ? app.translator.trans('ernestdefoe-giveaways.forum.claimed')
                          : app.translator.trans('ernestdefoe-giveaways.forum.unclaimed'),
                      ]}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  fairnessBlock(g: Giveaway): Mithril.Children {
    if (g.status !== 'drawn' || !g.drawSeed) return null;
    return (
      <section className="GiveawayPage-section GiveawayPage-fairness">
        <h2>
          <Icon name="fas fa-shield-alt" /> {app.translator.trans('ernestdefoe-giveaways.forum.fairness_label')}
        </h2>
        <p>{app.translator.trans('ernestdefoe-giveaways.forum.fairness_intro')}</p>
        <div className="GiveawayPage-fairnessField">
          <label>{app.translator.trans('ernestdefoe-giveaways.forum.seed_label')}</label>
          <code>{g.drawSeed}</code>
        </div>
        <div className="GiveawayPage-fairnessField">
          <label>{app.translator.trans('ernestdefoe-giveaways.forum.hash_label')}</label>
          <code>{g.entrantHash}</code>
        </div>
        {(g.winners || []).some((w) => w.forfeited) && (
          <p className="GiveawayPage-fairnessHelp helpText">{app.translator.trans('ernestdefoe-giveaways.forum.fairness_forfeit_help')}</p>
        )}
        <p className="GiveawayPage-fairnessHelp helpText">{app.translator.trans('ernestdefoe-giveaways.forum.fairness_help')}</p>
      </section>
    );
  }

  actionBox(g: Giveaway): Mithril.Children {
    const p = phase(g);
    const active = g.status === 'active';
    const entered = g.myEntries > 0;

    return (
      <div className="GiveawayPage-actionBox">
        {/* A contest's prize has no entrants of its own until it is paid. */}
        {(!g.contest || g.status !== 'active') && (
          <div className="GiveawayPage-stat">
            <strong>{g.entrantCount}</strong>
            <span>{app.translator.trans('ernestdefoe-giveaways.forum.entrants', { count: g.entrantCount })}</span>
          </div>
        )}

        {this.timing(g, p, active)}

        {g.calendar ? (
          // A calendar's draw is entered by opening its door, not from here.
          <Link className="Button Button--block" href={app.route('giveaways.advent', { slug: g.calendar.slug })}>
            <Icon name="fas fa-door-open" />{' '}
            {app.translator.trans(`ernestdefoe-giveaways.forum.advent.part_of_${g.calendar.role}`, { title: g.calendar.title })}
          </Link>
        ) : null}

        {g.contest ? this.contestBox(g, active) : active && !g.calendar && this.entryButton(g, p, entered)}

        {active && entered && g.postBonus > 0 && this.earnMore(g)}

        {active && this.consent(g)}

        {g.canViewParticipants && g.entrantCount > 0 && (
          <Button className="Button Button--block GiveawayPage-participantsButton" icon="fas fa-users" onclick={() => this.participants()}>
            {app.translator.trans('ernestdefoe-giveaways.forum.participants.button')}
          </Button>
        )}

        {g.discussionId && (
          <Link className="GiveawayPage-discussionLink" href={app.route('discussion', { id: String(g.discussionId) })}>
            <Icon name="far fa-comments" /> {app.translator.trans('ernestdefoe-giveaways.forum.view_discussion')}
          </Link>
        )}
      </div>
    );
  }

  /** A contest's prize: who wins it, and when. The contest is named only if the viewer can see it. */
  contestBox(g: Giveaway, active: boolean): Mithril.Children {
    const c = g.contest!;
    const t = (k: string, params = {}) => app.translator.trans('ernestdefoe-giveaways.forum.contests.' + k, params);
    const contest = c.title && c.slug ? <Link href={app.route('discussion', { id: c.slug })}>{c.title}</Link> : t('a_contest');
    const places = placeList(c.places);

    return (
      <div className="GiveawayPage-contest">
        <Icon name={c.mode === 'raffle' ? 'fas fa-ticket-alt' : 'fas fa-medal'} />
        <div>
          <p>{c.mode === 'raffle' ? t('page_raffle', { contest }) : t('page_prize', { contest, places, count: c.places.length })}</p>
          {active && <p className="helpText">{t('page_when')}</p>}
        </div>
      </div>
    );
  }

  /** The sponsor's opt-in box, for signed-in members (the server sends its sentence only to them). */
  consent(g: Giveaway): Mithril.Children {
    if (!g.sponsor || !g.sponsorConsentText || !app.session.user) return null;

    return (
      <ConsentBox
        sponsor={g.sponsor}
        campaign="giveaway"
        campaignId={g.id}
        checked={g.myConsent}
        text={g.sponsorConsentText}
        onchange={(on: boolean) => (g.myConsent = on)}
      />
    );
  }

  earnMore(g: Giveaway): Mithril.Children {
    const sources = g.mySources || {};
    const got = !!sources['post'];
    return (
      <div className="GiveawayPage-earn">
        <h4>{app.translator.trans('ernestdefoe-giveaways.forum.earn_more')}</h4>
        <div className={'GiveawayPage-earnItem' + (got ? ' is-done' : '')}>
          <Icon name={got ? 'fas fa-check-circle' : 'far fa-circle'} />
          {got
            ? app.translator.trans('ernestdefoe-giveaways.forum.earned_post', { count: g.postBonus })
            : app.translator.trans('ernestdefoe-giveaways.forum.earn_post', { count: g.postBonus })}
        </div>
      </div>
    );
  }

  manageBox(g: Giveaway): Mithril.Children {
    return (
      <div className="GiveawayPage-manage">
        <Button className="Button" icon="fas fa-pencil-alt" onclick={() => this.edit()}>
          {app.translator.trans('ernestdefoe-giveaways.forum.edit')}
        </Button>
        {g.canDraw && (
          <Button className="Button" icon="fas fa-dice" onclick={() => this.draw()}>
            {app.translator.trans('ernestdefoe-giveaways.forum.draw_now')}
          </Button>
        )}
        {g.canDelete && (
          <Button className="Button Button--danger" icon="fas fa-trash" onclick={() => this.remove()}>
            {app.translator.trans('ernestdefoe-giveaways.forum.delete')}
          </Button>
        )}
      </div>
    );
  }

  /** Enter, or why not: entered, hosting, not open yet, or log in first. */
  entryButton(g: Giveaway, p: string, entered: boolean): Mithril.Children {
    return entered ? (
      <div className="GiveawayPage-entered">
        <Icon name="fas fa-check-circle" /> {app.translator.trans('ernestdefoe-giveaways.forum.your_entries', { count: g.myEntries })}
      </div>
    ) : g.isHost ? (
      <div className="GiveawayPage-entered GiveawayPage-hosting">
        <Icon name="fas fa-gift" /> {app.translator.trans('ernestdefoe-giveaways.forum.hosting')}
      </div>
    ) : p === 'upcoming' ? (
      <Button className="Button Button--block" icon="fas fa-hourglass-start" disabled>
        {app.translator.trans('ernestdefoe-giveaways.forum.not_started')}
      </Button>
    ) : !app.session.user ? (
      <Button className="Button Button--primary Button--block" onclick={() => this.enter()}>
        {app.translator.trans('ernestdefoe-giveaways.forum.login_to_enter')}
      </Button>
    ) : (
      <Button className="Button Button--primary Button--block" icon="fas fa-ticket-alt" loading={this.entering} onclick={() => this.enter()}>
        {app.translator.trans('ernestdefoe-giveaways.forum.enter')}
      </Button>
    );
  }

  /** The countdown, and when it starts and is drawn. */
  timing(g: Giveaway, p: string, active: boolean): Mithril.Children {
    return (
      <>
        {p === 'upcoming' ? (
          <div className="GiveawayPage-countdown">
            <Icon name="fas fa-hourglass-start" /> {app.translator.trans('ernestdefoe-giveaways.forum.starts_in', { time: countdown(g.startsAt) })}
          </div>
        ) : active || p === 'draft' ? (
          <div className="GiveawayPage-countdown">
            <Icon name="fas fa-clock" /> {app.translator.trans('ernestdefoe-giveaways.forum.ends_in', { time: countdown(g.endsAt) })}
          </div>
        ) : (
          <div className="GiveawayPage-countdown">
            {app.translator.trans('ernestdefoe-giveaways.forum.ended')}
            {g.drawnAt ? [' · ', humanTime(new Date(g.drawnAt))] : null}
          </div>
        )}

        <dl className="GiveawayPage-times">
          {g.startsAt && [
            <dt>{app.translator.trans('ernestdefoe-giveaways.forum.starts_label')}</dt>,
            <dd>
              <time datetime={g.startsAt}>{dateTime(g.startsAt)}</time>
            </dd>,
          ]}
          <dt>{app.translator.trans('ernestdefoe-giveaways.forum.draw_time_label')}</dt>
          <dd>
            {/* Once drawn (a manager can draw early), when it actually happened. */}
            <time datetime={g.drawnAt || g.endsAt || ''}>{dateTime(g.drawnAt || g.endsAt)}</time>
          </dd>
        </dl>
      </>
    );
  }

  /** Claimed (and what to do next), or the claim form with any skill question. */
  claimArea(g: Giveaway, claimed: boolean): Mithril.Children {
    return (
      <>
        {claimed ? (
          <div className="GiveawayPage-claimed">
            <Icon name="fas fa-check-circle" /> {app.translator.trans('ernestdefoe-giveaways.forum.claimed')}
          </div>
        ) : (
          [
            g.skillQuestion ? (
              <div className="GiveawayPage-claimSkill">
                <p className="GiveawayPage-claimSkill-intro">{app.translator.trans('ernestdefoe-giveaways.forum.claim_skill_intro')}</p>
                <label>{g.skillQuestion}</label>
                {g.myAttemptsLeft !== null && (
                  <p className="GiveawayPage-claimSkill-attempts">
                    {app.translator.trans('ernestdefoe-giveaways.forum.claim_attempts_left', { count: g.myAttemptsLeft })}
                  </p>
                )}
                <input
                  className="FormControl"
                  type="text"
                  autocomplete="off"
                  value={this.answer}
                  placeholder={app.translator.trans('ernestdefoe-giveaways.forum.claim_answer_placeholder') as string}
                  oninput={(e: Event) => (this.answer = (e.target as HTMLInputElement).value)}
                  onkeydown={(e: KeyboardEvent) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      this.claim();
                    }
                  }}
                />
              </div>
            ) : null,
            <Button className="Button Button--primary" icon="fas fa-box-open" loading={this.claiming} onclick={() => this.claim()}>
              {app.translator.trans('ernestdefoe-giveaways.forum.claim')}
            </Button>,
          ]
        )}
      </>
    );
  }

  /** The cover, status, category, title and prize. */
  hero(g: Giveaway, p: string): Mithril.Children {
    return (
      <div
        className={'GiveawayPage-hero' + (g.coverUrl ? '' : ' GiveawayPage-hero--plain')}
        style={g.coverUrl ? { backgroundImage: `url("${g.coverUrl}")` } : undefined}
      >
        <div className="GiveawayPage-hero-overlay">
          <div className="container">
            <Link className="GiveawayPage-back" href={app.route('giveaways.index')}>
              <Icon name="fas fa-chevron-left" /> {app.translator.trans('ernestdefoe-giveaways.forum.nav')}
            </Link>
            <span className={`GiveawayCard-status GiveawayCard-status--${p}`}>{app.translator.trans(`ernestdefoe-giveaways.forum.status_${p}`)}</span>
            {g.category && (
              <span className="GiveawayPage-category" style={{ backgroundColor: g.category.color }}>
                {g.category.icon && <Icon name={g.category.icon} />} {g.category.name}
              </span>
            )}
            <h1 className="GiveawayPage-title">{g.title}</h1>
            <div className="GiveawayPage-prize">
              <Icon name="fas fa-trophy" /> {g.prize}
              {winnerCount(g.winnerCount)}
            </div>
            {g.sponsor && <SponsorBanner sponsor={g.sponsor} />}
          </div>
        </div>
      </div>
    );
  }
}

/** [1, 2, 3, 5] → "1–3, 5". */
function placeList(places: number[]): string {
  const runs: string[] = [];
  for (let i = 0; i < places.length; i++) {
    let j = i;
    while (j + 1 < places.length && places[j + 1] === places[j] + 1) j++;
    runs.push(j > i ? `${places[i]}–${places[j]}` : String(places[i]));
    i = j;
  }
  return runs.join(', ');
}
