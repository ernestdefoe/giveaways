import app from 'flarum/forum/app';
import addComposerChip from '../kit/composerChip';

/**
 * "Add giveaway" in the discussion and reply composers, as the UI kit's
 * composer chip (the FoF Polls pill; after the discussion title in a reply).
 * The giveaway is saved as a draft only its maker can see, and its link goes
 * into the post; the server publishes it when the post is posted (see
 * PublishFromPost). All but the chip lives in the form's lazy chunk.
 */
export default function addToComposer(): void {
  addComposerChip({
    key: 'giveaway',
    icon: 'fas fa-gift',
    label: (body) => app.translator.trans(`ernestdefoe-giveaways.forum.composer.${body.composer.fields.giveaway ? 'edit' : 'add'}`),
    active: (body) => !!body.composer.fields.giveaway,
    visible: () => !!app.forum.attribute('canCreateGiveaways'),
    onclick: (body) => import('../components/GiveawayFormModal').then(({ openFromComposer }) => openFromComposer(body.composer)),
  });
}
