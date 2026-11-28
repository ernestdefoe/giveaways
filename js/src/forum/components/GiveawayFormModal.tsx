import app from 'flarum/forum/app';
import Select from 'flarum/common/components/Select';
import FormModal from 'flarum/common/components/FormModal';
import type { IInternalModalAttrs } from 'flarum/common/components/Modal';
import type Mithril from 'mithril';
import Button from 'flarum/common/components/Button';
import Stream from 'flarum/common/utils/Stream';
import extractText from 'flarum/common/utils/extractText';
import TextEditor from 'flarum/common/components/TextEditor';

import { saveGiveaway, listCategories, showGiveaway, contestChoices } from '../../common/api';
import { hasMediaLibrary, pickImage } from '../utils/mediaLibrary';
import SponsorSelect from '../sponsors/SponsorSelect';
import type { ContestChoice, Giveaway, GiveawayCategory } from '../../common/api';

export interface GiveawayFormAttrs extends IInternalModalAttrs {
  giveaway?: Giveaway;
  categories?: GiveawayCategory[];
  /** Opened from the composer: saved as a draft that goes public with the post. */
  fromComposer?: boolean;
  /** Managers can name a sponsor. */
  canManage?: boolean;
  onsave?: (giveaway: Giveaway) => void;
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIso(local: string): string | null {
  if (!local) return null;
  const d = new Date(local);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export default class GiveawayFormModal extends FormModal<GiveawayFormAttrs> {
  titleInput!: Stream<string>;
  prize!: Stream<string>;
  description!: Stream<string>;
  rules!: Stream<string>;
  skillQuestion!: Stream<string>;
  skillAnswer!: Stream<string>;
  skillAttempts!: Stream<number>;
  coverUrl!: Stream<string>;
  endsAt!: Stream<string>;
  startsAt!: Stream<string>;
  winnerCount!: Stream<number>;
  postBonus!: Stream<number>;
  minPosts!: Stream<number>;
  minAgeDays!: Stream<number>;
  categoryId!: Stream<number>;
  sponsorId!: Stream<number | null>;
  /** A Rosette contest's prize (only while Rosette lets this member attach prizes). */
  contestId!: Stream<number | null>;
  contestMode!: Stream<'prize' | 'raffle'>;
  contestPlaces!: Stream<string>;
  contests: ContestChoice[] | null = null;
  claimInstructions!: Stream<string>;
  claimLines!: Stream<string>;
  categories: GiveawayCategory[] = [];
  /** Set by the "Save as draft" button, read by onsubmit. */
  asDraft = false;
  /**
   * Core's TextEditor assigns `composer.editor` when it builds, with no guard,
   * and toolbar buttons (Markdown, Scribe, uploads, mentions) read it back.
   * Any object with an `editor` slot will do; one per editor.
   */
  descriptionHost: { editor?: unknown } = {};
  rulesHost: { editor?: unknown } = {};

  oninit(vnode: Mithril.Vnode<GiveawayFormAttrs>) {
    super.oninit(vnode);
    const g = this.attrs.giveaway;
    this.categories = this.attrs.categories || [];
    if (!this.categories.length) {
      listCategories().then((res) => {
        this.categories = res.data || [];
        m.redraw();
      });
    }
    this.categoryId = Stream(g?.category?.id || 0);
    this.sponsorId = Stream(g?.sponsor ? Number(g.sponsor.id) : null);
    this.contestId = Stream(g?.contestLink?.id ?? null);
    this.contestMode = Stream(g?.contestLink?.mode ?? 'prize');
    this.contestPlaces = Stream(g?.contestLink?.places ?? '1');
    if (this.offersContests()) {
      contestChoices()
        .then((list) => (this.contests = list))
        .catch(() => (this.contests = []))
        .finally(() => m.redraw());
    }
    this.claimInstructions = Stream(g?.claimInstructions || '');
    this.claimLines = Stream(g?.claimLines || '');
    this.titleInput = Stream(g?.title || '');
    this.prize = Stream(g?.prize || '');
    this.description = Stream(g?.description || '');
    this.rules = Stream(g?.rules || '');
    this.skillQuestion = Stream(g?.skillQuestion || '');
    this.skillAnswer = Stream(g?.skillAnswer || '');
    this.skillAttempts = Stream(g?.skillAttempts || 0);
    this.coverUrl = Stream(g?.coverUrl || '');
    this.endsAt = Stream(toLocalInput(g?.endsAt));
    this.startsAt = Stream(toLocalInput(g?.startsAt));
    this.winnerCount = Stream(g?.winnerCount || 1);
    this.postBonus = Stream(g?.postBonus || 0);
    this.minPosts = Stream(g?.minPosts || 0);
    this.minAgeDays = Stream(g?.minAgeDays || 0);
  }

  /** Rosette tells the forum whether this member may attach prizes; without Rosette it says nothing. */
  offersContests(): boolean {
    return !!app.forum.attribute<boolean>('rosetteCanAttachPrizes') && !this.attrs.fromComposer && !this.attrs.giveaway?.calendar;
  }

  /** Make the giveaway a contest's prize: pay some places, or a raffle among the entrants. */
  contestFields(): Mithril.Children {
    const list = this.contests;
    if (!this.offersContests() || !list || (!list.length && !this.contestId())) return null;
    const t = (k: string, params = {}) => app.translator.trans('ernestdefoe-giveaways.forum.contests.' + k, params);
    const id = this.contestId();
    const known = list.some((c) => c.id === id);

    return (
      <div className="Form-group GiveawayFormModal-contest">
        <label>{t('label')}</label>
        <Select
          wrapperAttrs={{ className: 'GwSelect' }}
          value={id ? `c${id}` : ''}
          options={{
            '': extractText(t('none')),
            ...(id && !known ? { [`c${id}`]: extractText(t('current')) } : {}),
            ...Object.fromEntries(list.map((c) => [`c${c.id}`, c.title])),
          }}
          onchange={(v: string) => this.contestId(v ? parseInt(v.slice(1), 10) : null)}
        />
        {id && (
          <div className="GiveawayFormModal-contestMode">
            {(['prize', 'raffle'] as const).map((mode) => (
              <label className="checkbox">
                <input type="radio" name="contestMode" checked={this.contestMode() === mode} onchange={() => this.contestMode(mode)} />
                {t(`mode_${mode}`)}
              </label>
            ))}
            {this.contestMode() === 'prize' && (
              <input
                className="FormControl GiveawayFormModal-contestPlaces"
                value={this.contestPlaces()}
                placeholder="1-3"
                aria-label={extractText(t('places_label'))}
                oninput={(e: Event) => this.contestPlaces((e.target as HTMLInputElement).value)}
              />
            )}
          </div>
        )}
        <p className="helpText">{t(id ? (this.contestMode() === 'prize' ? 'help_prize' : 'help_raffle') : 'help')}</p>
      </div>
    );
  }

  /** A contest prize that pays places: its winners are whoever placed, so the count isn't set here. */
  paysPlaces(): boolean {
    return this.offersContests() ? !!this.contestId() && this.contestMode() === 'prize' : this.attrs.giveaway?.contestLink?.mode === 'prize';
  }

  /** Sent only when the contest part changed, so editing other fields never touches the link. */
  contestInput(): Record<string, unknown> {
    if (!this.offersContests()) return {};
    const was = this.attrs.giveaway?.contestLink;
    const changed =
      (was?.id ?? null) !== this.contestId() ||
      (this.contestId() && ((was?.mode ?? 'prize') !== this.contestMode() || (was?.places ?? '1') !== this.contestPlaces()));

    return changed ? { contestId: this.contestId(), contestMode: this.contestMode(), contestPlaces: this.contestPlaces() } : {};
  }

  manages(): boolean {
    return !!(this.attrs.giveaway ? this.attrs.giveaway.canManage : this.attrs.canManage);
  }

  className() {
    return 'GiveawayFormModal Modal--large';
  }

  title() {
    return this.attrs.giveaway
      ? app.translator.trans('ernestdefoe-giveaways.forum.edit')
      : this.attrs.fromComposer
        ? app.translator.trans('ernestdefoe-giveaways.forum.composer.add')
        : app.translator.trans('ernestdefoe-giveaways.forum.create');
  }

  content(): Mithril.Children {
    return (
      <div className="Modal-body">
        <div className="Form">
          {this.textFields()}
          {this.skillFields()}
          {this.coverAndCategory()}
          {this.manages() && <SponsorSelect value={this.sponsorId()} onchange={(id: number | null) => this.sponsorId(id)} />}
          {this.contestFields()}
          {this.timesAndNumbers()}
          {this.claimFields()}
          {this.actions()}
        </div>
      </div>
    );
  }

  /** Title, prize, description and official rules. */
  textFields(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        {this.field(
          t('title_label'),
          <input
            className="FormControl"
            value={this.titleInput()}
            placeholder={t('title_placeholder') as string}
            oninput={(e: Event) => this.titleInput((e.target as HTMLInputElement).value)}
          />
        )}
        {this.field(
          t('prize_label'),
          <input
            className="FormControl"
            value={this.prize()}
            placeholder={t('prize_placeholder') as string}
            oninput={(e: Event) => this.prize((e.target as HTMLInputElement).value)}
          />
        )}
        {this.field(t('description_label'), this.editor(this.descriptionHost, this.description, t('description_placeholder') as string))}
        {this.field(t('rules_label'), this.editor(this.rulesHost, this.rules, t('rules_placeholder') as string), t('rules_help'))}
      </>
    );
  }

  /** The skill-testing question, its answer and the attempts allowed. */
  skillFields(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        <div className="GiveawayFormModal-row">
          {this.field(
            t('skill_question_label'),
            <input
              className="FormControl"
              value={this.skillQuestion()}
              disabled={this.drawn()}
              placeholder={t('skill_question_placeholder') as string}
              oninput={(e: Event) => this.skillQuestion((e.target as HTMLInputElement).value)}
            />
          )}
          {this.field(
            t('skill_answer_label'),
            <input
              className="FormControl"
              value={this.skillAnswer()}
              disabled={this.drawn()}
              oninput={(e: Event) => this.skillAnswer((e.target as HTMLInputElement).value)}
            />
          )}
        </div>
        <p className="helpText GiveawayFormModal-skillHelp">{t('skill_answer_help')}</p>
        {this.numberField(t('skill_attempts_label'), this.skillAttempts, 0, t('skill_attempts_help'), this.drawn())}
      </>
    );
  }

  /** Cover image (or the media library) and category. */
  coverAndCategory(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        {this.field(
          t('cover_label'),
          <div className="GiveawayFormModal-cover">
            <input
              className="FormControl"
              value={this.coverUrl()}
              placeholder={t('cover_placeholder') as string}
              oninput={(e: Event) => this.coverUrl((e.target as HTMLInputElement).value)}
            />
            {hasMediaLibrary() && (
              <Button className="Button" icon="fas fa-photo-video" onclick={() => pickImage((url) => this.coverUrl(url))}>
                {t('cover_pick')}
              </Button>
            )}
          </div>
        )}
        {this.categories.length > 0 &&
          this.field(
            t('category_label'),
            // Keyed "c12", not 12: integer-like keys would be re-sorted ahead of "None".
            <Select
              wrapperAttrs={{ className: 'GwSelect' }}
              value={this.categoryId() ? `c${this.categoryId()}` : ''}
              options={{ '': extractText(t('category_none')), ...Object.fromEntries(this.categories.map((c) => [`c${c.id}`, c.name])) }}
              onchange={(v: string) => this.categoryId(v ? parseInt(v.slice(1), 10) : 0)}
            />
          )}
      </>
    );
  }

  /** Start and end, winners, the posting bonus and eligibility. */
  timesAndNumbers(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        <div className="GiveawayFormModal-row">
          {this.field(
            t('starts_label'),
            <input
              type="datetime-local"
              className="FormControl"
              value={this.startsAt()}
              oninput={(e: Event) => this.startsAt((e.target as HTMLInputElement).value)}
            />
          )}
          {this.field(
            t('ends_label'),
            <input
              type="datetime-local"
              className="FormControl"
              value={this.endsAt()}
              disabled={this.drawn()}
              oninput={(e: Event) => this.endsAt((e.target as HTMLInputElement).value)}
            />
          )}
        </div>

        <div className="GiveawayFormModal-row">
          {this.paysPlaces()
            ? this.numberField(
                t('winner_count_label'),
                this.winnerCount,
                1,
                app.translator.trans('ernestdefoe-giveaways.forum.contests.winners_by_places'),
                true
              )
            : this.numberField(t('winner_count_label'), this.winnerCount, 1, undefined, this.drawn())}
          {this.numberField(t('post_bonus_label'), this.postBonus, 0, t('post_bonus_help'))}
        </div>
        <div className="GiveawayFormModal-row">
          {this.numberField(t('min_posts_label'), this.minPosts, 0)}
          {this.numberField(t('min_age_label'), this.minAgeDays, 0)}
        </div>
      </>
    );
  }

  /** Claim instructions and the one-prize-per-winner list. */
  claimFields(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        {this.field(
          t('claim_label'),
          <textarea
            className="FormControl"
            rows={3}
            value={this.claimInstructions()}
            placeholder={t('claim_placeholder') as string}
            oninput={(e: Event) => this.claimInstructions((e.target as HTMLTextAreaElement).value)}
          />,
          t('claim_help')
        )}
        {this.field(
          t('claim_lines_label'),
          <textarea
            className="FormControl GiveawayFormModal-claimLines"
            rows={4}
            value={this.claimLines()}
            placeholder={t('claim_lines_placeholder') as string}
            oninput={(e: Event) => this.claimLines((e.target as HTMLTextAreaElement).value)}
          />,
          t('claim_lines_help')
        )}
      </>
    );
  }

  /** Save (or add to post), and save as a draft. */
  actions(): Mithril.Children {
    const t = (k: string) => app.translator.trans('ernestdefoe-giveaways.forum.form.' + k);
    return (
      <>
        <div className="Form-group GiveawayFormModal-actions">
          <Button
            type="submit"
            className="Button Button--primary"
            loading={this.loading && !this.asDraft}
            onclick={() => {
              // A handler returning false would cancel the submit (Mithril).
              this.asDraft = false;
            }}
          >
            {this.attrs.fromComposer && !this.attrs.giveaway ? t('add_to_post') : t('submit')}
          </Button>
          {!this.attrs.giveaway && !this.attrs.fromComposer && (
            <Button
              type="submit"
              className="Button"
              icon="far fa-file"
              loading={this.loading && this.asDraft}
              onclick={() => {
                this.asDraft = true;
              }}
            >
              {t('save_draft')}
            </Button>
          )}
        </div>
        {this.attrs.fromComposer && <p className="helpText">{t('composer_help')}</p>}
      </>
    );
  }

  /** The forum's own post editor, so the text formats exactly as a post does. */
  editor(host: { editor?: unknown }, stream: Stream<string>, placeholder: string): Mithril.Children {
    return (
      <div className="GiveawayFormModal-editor">
        <TextEditor
          composer={host}
          value={stream()}
          placeholder={placeholder}
          disabled={this.loading}
          onchange={(v: string) => stream(v)}
          onsubmit={() => {}}
        />
      </div>
    );
  }

  field(label: Mithril.Children, control: Mithril.Children, help?: Mithril.Children): Mithril.Children {
    return (
      <div className="Form-group">
        <label>{label}</label>
        {control}
        {help && <p className="helpText">{help}</p>}
      </div>
    );
  }

  /** The terms a draw was made and judged under are fixed once it has run. */
  drawn(): boolean {
    return !!this.attrs.giveaway && this.attrs.giveaway.status !== 'active';
  }

  numberField(label: Mithril.Children, stream: Stream<number>, min: number, help?: Mithril.Children, disabled = false): Mithril.Children {
    return (
      <div className="Form-group">
        <label>{label}</label>
        <input
          type="number"
          className="FormControl"
          min={min}
          value={stream()}
          disabled={disabled}
          oninput={(e: Event) => stream(parseInt((e.target as HTMLInputElement).value, 10) || 0)}
        />
        {help && <p className="helpText">{help}</p>}
      </div>
    );
  }

  onsubmit(e: Event) {
    e.preventDefault();
    this.loading = true;

    const attrs = {
      title: this.titleInput(),
      prize: this.prize(),
      description: this.description(),
      rules: this.rules(),
      skillQuestion: this.skillQuestion(),
      skillAnswer: this.skillAnswer(),
      skillAttempts: this.skillAttempts(),
      coverUrl: this.coverUrl(),
      endsAt: toIso(this.endsAt()),
      startsAt: toIso(this.startsAt()),
      winnerCount: this.winnerCount(),
      postBonus: this.postBonus(),
      minPosts: this.minPosts(),
      minAgeDays: this.minAgeDays(),
      categoryId: this.categoryId() || null,
      ...(this.manages() ? { sponsorId: this.sponsorId() } : {}),
      ...this.contestInput(),
      claimInstructions: this.claimInstructions(),
      claimLines: this.claimLines(),
      // New from the composer, or "Save as draft": only its maker sees it.
      ...(!this.attrs.giveaway && (this.attrs.fromComposer || this.asDraft) ? { draft: true } : {}),
    };

    saveGiveaway(attrs, this.attrs.giveaway?.id)
      .then((res) => {
        this.loading = false;
        app.alerts.show({ type: 'success' }, app.translator.trans('ernestdefoe-giveaways.forum.saved'));
        this.hide();
        this.attrs.onsave?.(res.data);
      })
      .catch((err) => {
        this.loading = false;
        this.onerror(err);
      });
  }
}

/** The link that ties a draft to its post: posting the post publishes the draft. */
function linkFor(slug: string): string {
  const url = app.forum.attribute<string>('baseUrl') + '/giveaways/' + encodeURIComponent(slug);
  // Scribe turns a Markdown link into a real one on insert; every other editor
  // autolinks a bare URL. On a line of its own, it shows as the giveaway's card.
  const scribe = 'ernestdefoe-scribe' in ((window as any).flarum?.extensions || {});
  return scribe ? `\n\n[${url}](${url})\n\n` : `\n\n${url}\n\n`;
}

/** Opened by the composer's "Add giveaway" / "Edit giveaway" button. */
export function openFromComposer(state: any): void {
  const attached: { id: number; slug: string } | undefined = state.fields.giveaway;

  const show = (giveaway?: Giveaway) =>
    app.modal.show(GiveawayFormModal, {
      giveaway,
      fromComposer: true,
      onsave: (saved: Giveaway) => {
        if (!attached) state.editor?.insertAtCursor(linkFor(saved.slug), false);
        state.fields.giveaway = { id: saved.id, slug: saved.slug };
        m.redraw();
      },
    });

  if (!attached) {
    show();
    return;
  }

  // Editing: the form needs the full giveaway (the description's source and all).
  showGiveaway(attached.id).then(
    (res) => show(res.data),
    () => show()
  );
}
