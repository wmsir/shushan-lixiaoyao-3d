import '@shushan/core/styles.css';
import './desktop.css';
import { setActivePlatformProfile } from '@shushan/core/platform/PlatformProfile';
import { DESKTOP_PLATFORM_PROFILE } from './platformProfile';
import { Game } from '@shushan/core/game/Game';

setActivePlatformProfile(DESKTOP_PLATFORM_PROFILE);
document.documentElement.dataset.platform = 'desktop';
document.body.classList.add('platform-desktop');

const appRoot = document.querySelector<HTMLElement>('#app');
appRoot?.classList.remove('mobile-mode');
appRoot?.classList.add('desktop-mode', 'platform-desktop');

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) {
  throw new Error('Missing #game-canvas element in desktop app.');
}

const game = new Game(canvas);
game.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
  });
}
