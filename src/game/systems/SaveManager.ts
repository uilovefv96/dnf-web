import {
  clearSavedGame,
  createCharacterSlot,
  createEmptyAccountSave,
  deleteCharacterFromAccount,
  getBrowserStorage,
  loadAccountSaveDefensive,
  MAX_CHARACTER_SLOTS,
  writeAccountSaveAtomic,
  type AccountSaveV5,
  type CharacterSaveSlot,
  type GameSettings,
} from '../../core/save';
import type { HeroClassId } from '../../core/types';

export class AccountSaveManager {
  public account: AccountSaveV5;
  public restoredFromBackup = false;
  public migratedFromLegacy = false;
  public loadError?: string;

  constructor() {
    this.account = createEmptyAccountSave();
    this.reload();
  }

  reload(): void {
    const storage = getBrowserStorage();
    if (!storage) {
      this.account = createEmptyAccountSave();
      return;
    }
    const res = loadAccountSaveDefensive(storage);
    this.restoredFromBackup = res.restoredFromBackup;
    this.migratedFromLegacy = res.migratedFromLegacy;
    this.loadError = res.error;
    if (res.account) {
      this.account = res.account;
      if (res.migratedFromLegacy) {
        this.persist();
      }
    } else {
      this.account = createEmptyAccountSave();
    }
  }

  persist(): boolean {
    const storage = getBrowserStorage();
    if (!storage) return false;
    return writeAccountSaveAtomic(storage, this.account);
  }

  getActiveCharacter(): CharacterSaveSlot | null {
    if (!this.account.activeCharacterId) return this.account.characters[0] ?? null;
    return (
      this.account.characters.find((c) => c.id === this.account.activeCharacterId) ??
      this.account.characters[0] ??
      null
    );
  }

  selectCharacter(id: string): CharacterSaveSlot | null {
    const found = this.account.characters.find((c) => c.id === id);
    if (!found) return null;
    this.account.activeCharacterId = found.id;
    found.lastPlayedAt = Date.now();
    this.persist();
    return found;
  }

  createCharacter(name: string, heroClass: HeroClassId): { ok: boolean; character?: CharacterSaveSlot; error?: string } {
    if (this.account.characters.length >= MAX_CHARACTER_SLOTS) {
      return { ok: false, error: `最多支持创建 ${MAX_CHARACTER_SLOTS} 个角色槽位` };
    }
    const slot = createCharacterSlot(name, heroClass);
    this.account.characters.push(slot);
    this.account.activeCharacterId = slot.id;
    this.persist();
    return { ok: true, character: slot };
  }

  deleteCharacter(id: string): boolean {
    const ok = deleteCharacterFromAccount(this.account, id);
    if (ok) this.persist();
    return ok;
  }

  updateSettings(patch: Partial<GameSettings>): GameSettings {
    this.account.settings = { ...this.account.settings, ...patch };
    this.persist();
    return this.account.settings;
  }

  importAccount(acc: AccountSaveV5): void {
    this.account = acc;
    this.persist();
  }

  resetAll(): void {
    const storage = getBrowserStorage();
    if (storage) clearSavedGame(storage);
    this.account = createEmptyAccountSave();
  }
}
