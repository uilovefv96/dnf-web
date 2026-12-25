import './style.css';
import './styles/rpgModals.css';
import './styles/overlays.css';
import './styles/charSelect.css';
import './styles/adventureHub.css';
import './styles/touchControls.css';
import Phaser from 'phaser';
import BootScene from './game/scenes/BootScene';
import PlayScene, { VIEW_H, VIEW_W } from './game/scenes/PlayScene';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: VIEW_W,
  height: VIEW_H,
  backgroundColor: '#120d16',
  pixelArt: false,
  antialias: true,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, PlayScene],
};

const game = new Phaser.Game(config);

if (import.meta.env.DEV) {
  (window as unknown as { __DNF_GAME__?: Phaser.Game }).__DNF_GAME__ = game;
}
