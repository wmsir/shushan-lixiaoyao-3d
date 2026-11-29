import '@shushan/core/styles.css';
import './mobile.css';
import { setActivePlatformProfile } from '@shushan/core/platform/PlatformProfile';
import { MOBILE_PLATFORM_PROFILE } from './platformProfile';
import { initNativeShell } from '@shushan/core/core/NativeBridge';
import { Game } from '@shushan/core/game/Game';

setActivePlatformProfile(MOBILE_PLATFORM_PROFILE);
document.documentElement.dataset.platform = 'mobile';
document.body.classList.add('platform-mobile', 'mobile-touch-app');

initNativeShell();

const appRoot = document.querySelector<HTMLElement>('#app');
appRoot?.classList.add('mobile-mode', 'platform-mobile');

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
if (!canvas) {
  throw new Error('Missing #game-canvas element in mobile app.');
}

const game = new Game(canvas);
game.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    game.dispose();
  });
}
