const ID_KEY = 'miju_player_id';
const NAME_KEY = 'miju_player_name';

export function getPlayerId(): string {
  try {
    let id = localStorage.getItem(ID_KEY)?.trim() || '';
    if (id.startsWith('usr_') && /^[A-Za-z0-9]{6}$/.test(id.slice(4))) {
      id = id.slice(4).toUpperCase();
      localStorage.setItem(ID_KEY, id);
      return id;
    }
    if (!/^[A-Za-z0-9]{6}$/.test(id)) {
      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      id = code;
      localStorage.setItem(ID_KEY, id);
    }
    return id.toUpperCase();
  } catch {
    return Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, 'X');
  }
}

export function getPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

export function savePlayerName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name.trim());
  } catch {
    // ignore storage errors
  }
}
