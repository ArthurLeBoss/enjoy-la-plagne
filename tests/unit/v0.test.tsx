import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderAt } from './render';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';
import { setFlagOverrides } from '../../src/flags';

function mockLinks(body: unknown, ok = true) {
  vi.stubGlobal('fetch', vi.fn(async () => (ok ? new Response(JSON.stringify(body)) : new Response('', { status: 500 }))));
}

describe('V0 · aiguilleur', () => {
  beforeEach(() => {
    setFlagOverrides({ v1: false });
    vi.unstubAllGlobals();
  });

  it('chaque zone ouvre son lien, après avertissement', async () => {
    mockLinks({ general: '', zones: { belleplagne: 'https://chat.whatsapp.com/bp' } });
    renderAt(<App />);
    const list = screen.getByRole('list', { name: 'Zones de la station' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(11);
    expect(document.querySelector('svg.zone-map, .zone-map')).toBeNull();
    await userEvent.click(await within(list).findByRole('button', { name: 'Rejoindre le groupe de Belle Plagne' }));
    const dialog = screen.getByRole('dialog', { name: 'Tu quittes Enjoy' });
    expect(within(dialog).getByRole('link', { name: 'Ouvrir quand même' })).toHaveAttribute('href', 'https://chat.whatsapp.com/bp');
    expect(within(dialog).getByRole('link', { name: 'Ouvrir quand même' })).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it("dit honnêtement quand une zone n'a pas encore de groupe", async () => {
    mockLinks({ zones: {} });
    renderAt(<App />);
    expect((await screen.findAllByText('Pas encore de groupe pour cette zone.')).length).toBe(11);
  });

  it('propose de réessayer si la config ne charge pas', async () => {
    mockLinks({}, false);
    renderAt(<App />);
    expect(await screen.findByRole('alert')).toHaveTextContent("Les liens n'ont pas chargé");
  });

  it('ne pose aucun cookie et ne collecte rien', async () => {
    mockLinks({ zones: {} });
    renderAt(<App />);
    expect(document.cookie).toBe('');
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(/Cette page ne collecte rien/)).toBeInTheDocument();
  });

  it('génère le QR code de l’adresse du site', async () => {
    mockLinks({ zones: {} });
    renderAt(<App />, '/qr');
    const qr = await screen.findByTestId('qr');
    await vi.waitFor(() => expect(qr.innerHTML).toContain('<svg'));
    expect(qr).toHaveAttribute('aria-label', window.location.origin);
  });
});
