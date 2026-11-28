import app from 'flarum/forum/app';
import Select from 'flarum/common/components/Select';
import extractText from 'flarum/common/utils/extractText';
import Component from 'flarum/common/Component';
import type Mithril from 'mithril';
import { listSponsors } from '../../common/sponsors';
import type { Sponsor } from '../../common/sponsors';

export interface SponsorSelectAttrs {
  value: number | null;
  onchange: (id: number | null) => void;
}

/**
 * Managers pick the sponsor presenting a giveaway or calendar. Option values
 * are strings ("s12") so the browser keeps "No sponsor" first.
 */
export default class SponsorSelect extends Component<SponsorSelectAttrs> {
  sponsors: Sponsor[] | null = null;

  oninit(vnode: Mithril.Vnode<SponsorSelectAttrs, this>) {
    super.oninit(vnode);
    listSponsors()
      .then((list) => (this.sponsors = list))
      .catch(() => (this.sponsors = []))
      .finally(() => m.redraw());
  }

  view(): Mithril.Children {
    const t = (key: string) => app.translator.trans(`ernestdefoe-giveaways.forum.sponsors.${key}`);
    const list = this.sponsors;
    if (!list || (!list.length && !this.attrs.value)) return null;

    return (
      <div className="Form-group SponsorSelect">
        <label>{t('select_label')}</label>
        <Select
          wrapperAttrs={{ className: 'GwSelect' }}
          value={this.attrs.value ? `s${this.attrs.value}` : ''}
          options={{ '': extractText(t('select_none')), ...Object.fromEntries(list.map((s) => [`s${s.id}`, s.name])) }}
          onchange={(v: string) => this.attrs.onchange(v ? parseInt(v.slice(1), 10) : null)}
        />
        <p className="helpText">{t('select_help')}</p>
      </div>
    );
  }
}
