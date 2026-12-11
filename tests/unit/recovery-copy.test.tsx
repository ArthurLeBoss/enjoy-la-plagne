import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../../src/i18n';
import { RecoveryCodePage } from '../../src/features/account/RecoveryCodePage';
import { copyText } from '../../src/lib/clipboard';

const CODE = 'K7MP2QXR';
function mount() {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/compte/code', state: { code: CODE, next: '/' } }]}>
      <Routes><Route path="/compte/code" element={<RecoveryCodePage />} /></Routes>
    </MemoryRouter>
  );
}
const exec = vi.fn();
beforeEach(() => {
  exec.mockReset();
  Object.defineProperty(document, 'execCommand', { value: exec, configurable: true, writable: true });
});
afterEach(() => vi.unstubAllGlobals());

describe('code de récupération : copier et vérifier', () => {
  it('https : API moderne, avec confirmation visible', async () => {
    const u = userEvent.setup(); // installe son propre presse-papiers : on pose le nôtre après
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mount();
    await u.click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(writeText).toHaveBeenCalledWith('K7MP 2QXR');
    expect(await screen.findByRole('button', { name: 'Code copié' })).toBeInTheDocument();
    expect(screen.getByText(/dans ton presse-papiers/)).toBeInTheDocument();
  });

  it('http sur téléphone (pas d’API moderne) : copie de secours, même confirmation', async () => {
    vi.stubGlobal('isSecureContext', false);
    exec.mockReturnValue(true);
    mount();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(exec).toHaveBeenCalledWith('copy');
    expect(await screen.findByText(/dans ton presse-papiers/)).toBeInTheDocument();
  });

  it('copie impossible : message clair au lieu d’un échec silencieux', async () => {
    vi.stubGlobal('isSecureContext', false);
    exec.mockReturnValue(false);
    mount();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copier le code' }));
    expect(await screen.findByText(/La copie ne marche pas sur ce navigateur/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copier le code' })).toBeInTheDocument();
  });

  it('« Vérifier mon code » : le code collé (avec espace, en minuscules) est reconnu ; un faux code est signalé', async () => {
    const u = userEvent.setup();
    mount();
    const field = screen.getByLabelText(/Vérifier mon code/);
    await u.type(field, 'k7mp 2qxr');
    expect(screen.getByText("C'est le bon code. Garde-le bien.")).toBeInTheDocument();
    await u.clear(field);
    await u.type(field, 'K7MP2QXX');
    expect(screen.getByText(/Ce n'est pas le même code/)).toBeInTheDocument();
    // Le bouton Continuer reste lié à « Je l'ai noté », pas à la vérification.
    expect(screen.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  });

  it('copyText : l’API moderne qui échoue (iPhone) bascule sur le secours', async () => {
    vi.stubGlobal('isSecureContext', true);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) }, configurable: true });
    exec.mockReturnValue(true);
    expect(await copyText('abc')).toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
  });
});
