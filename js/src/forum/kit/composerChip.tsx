import { extend } from 'flarum/common/extend';
import Button from 'flarum/common/components/Button';
import Icon from 'flarum/common/components/Icon';
import type ItemList from 'flarum/common/utils/ItemList';
import type Mithril from 'mithril';
import k, { cx } from '../../common/kit/k';

export interface ComposerChipOptions {
  /** The ItemList key, e.g. 'myext-poll'. Unique across the forum: start it with the extension's id. */
  key: string;
  /** The chip's text; it gets the composer body, so it can say "Edit poll" once one is added. */
  label: (body: any) => Mithril.Children;
  /**
   * Recommended: a Font Awesome icon before the label ('fas fa-chart-bar'), as the chips beside it (Stances,
   * Predictions, Giveaways) show one. Without it the chip reads smaller than its neighbours.
   */
  icon?: string;
  /** A filled chip (something is attached) rather than the dotted "add" look. */
  active?: (body: any) => boolean;
  /** Whether to show it at all, e.g. a permission. Default: always. */
  visible?: (body: any) => boolean;
  onclick: (body: any) => void;
  /** Which composers get it. Default discussion + reply; 'edit' adds the edit-post composer. */
  composers?: ('discussion' | 'reply' | 'edit')[];
}

const PATHS = {
  discussion: 'flarum/forum/components/DiscussionComposer',
  reply: 'flarum/forum/components/ReplyComposer',
  edit: 'flarum/forum/components/EditPostComposer',
};

// The header order. A discussion's chips come before the title field; in a reply the discussion's
// title must stay FIRST, because phones lift the first header item into the top bar (FoF Polls uses
// the same two numbers).
const PRIORITY = { discussion: 1, reply: -10, edit: -10 };

/**
 * Adds a chip ("Add poll") to the composer header, in the FoF Polls pill style, with the spacing core's
 * -4px header margin would otherwise eat (rules.md UI 1). Extends the lazy composers by module name,
 * never by prototype. Call it from the forum initializer.
 */
export default function addComposerChip(options: ComposerChipOptions): void {
  const composers = options.composers || (['discussion', 'reply'] as ('discussion' | 'reply' | 'edit')[]);

  composers.forEach((which) => {
    extend(PATHS[which], 'headerItems', function (this: any, items: ItemList<Mithril.Children>) {
      if (options.visible && !options.visible(this)) return;

      const on = options.active ? options.active(this) : false;

      items.add(
        options.key,
        <Button
          className={cx('Button Button--ua-reset', k('ComposerChip'))}
          itemClassName={k('ComposerChip', 'item')}
          onclick={() => options.onclick(this)}
        >
          <span className={cx(k('ComposerChip', 'label'), on ? 'is-active' : 'is-empty')}>
            {options.icon ? <Icon name={options.icon} className={k('ComposerChip', 'icon')} /> : null}
            {options.label(this)}
          </span>
        </Button>,
        PRIORITY[which]
      );
    });
  });

  // Deliberate, and the same as FoF Polls: with no focusOnSelector, core focuses the composer's FIRST input when a
  // reply (or an edit) opens, which is this chip, so the member's typing goes nowhere. This points it at the text
  // editor, and only when nothing (core, another extension) has set one already (??=).
  composers
    .filter((which) => which !== 'discussion')
    .forEach((which) => {
      flarum.reg.onLoad('core', PATHS[which].replace('flarum/', ''), (Composer: any) => {
        Composer.focusOnSelector ??= () => '.TextEditor-editor';
      });
    });
}
