import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';

vi.mock('../api', () => ({
    getOAuthHandoffInfo: vi.fn(),
    connectMetaOAuthHandoff: vi.fn(),
    fbHandoffConnectUrl: (h) => `https://api.test/api/facebook/connect-handoff?h=${h}`,
}));
vi.mock('../utils/metaSdk', () => ({
    META_APP_ID: '1', SIGNUP_CONFIG_ID: '2', SIGNUP_CONFIGURED: true,
    loadFacebookSdk: vi.fn(() => Promise.resolve({ login: vi.fn() })),
}));

import { getOAuthHandoffInfo } from '../api';
import ConnectHandoffPage from './ConnectHandoffPage';

const renderAt = (url, mode) => render(
    <MemoryRouter initialEntries={[url]}>
        <Routes>
            <Route path="/connect/:x" element={<ConnectHandoffPage mode={mode} />} />
        </Routes>
    </MemoryRouter>
);

beforeEach(() => vi.clearAllMocks());

describe('ConnectHandoffPage', () => {
    test('done page shows success and a button back to the white-label app', async () => {
        getOAuthHandoffInfo.mockResolvedValue({ data: { success: true, provider: 'facebook', appName: 'dConsumeri AI', returnUrl: 'https://dconsumeri-ai.vercel.app/integrations/facebook', used: true, expired: false } });
        renderAt('/connect/done?provider=facebook&status=success&pages=2&h=tok', 'done');
        expect(screen.getByText('Successfully connected')).toBeTruthy();
        const btn = await screen.findByText('Go back to dConsumeri AI');
        expect(btn.getAttribute('href')).toBe('https://dconsumeri-ai.vercel.app/integrations/facebook?connected=true&pages=2');
    });

    test('done page on error explains and offers retry while the link is unused', async () => {
        getOAuthHandoffInfo.mockResolvedValue({ data: { success: true, provider: 'facebook', appName: 'dConsumeri AI', returnUrl: 'https://x.app/integrations/facebook', used: false, expired: false } });
        renderAt('/connect/done?provider=facebook&status=error&error=access_denied&h=tok', 'done');
        expect(screen.getByText('Connection not completed')).toBeTruthy();
        expect(screen.getByText('Permission was not given on Facebook.')).toBeTruthy();
        await waitFor(() => expect(screen.getByText('Try again').getAttribute('href')).toBe('/connect/facebook?h=tok'));
    });

    test('whatsapp start shows the app name and the connect button', async () => {
        getOAuthHandoffInfo.mockResolvedValue({ data: { success: true, provider: 'whatsapp', appName: 'dConsumeri AI', returnUrl: 'https://x.app/whatsapp-setup', used: false, expired: false } });
        renderAt('/connect/whatsapp?h=tok', 'whatsapp');
        expect(await screen.findByText('Continue with WhatsApp')).toBeTruthy();
        expect(screen.getByText(/to dConsumeri AI/)).toBeTruthy();
    });

    test('used link is refused with a way back', async () => {
        getOAuthHandoffInfo.mockResolvedValue({ data: { success: true, provider: 'whatsapp', appName: 'dConsumeri AI', returnUrl: 'https://x.app/whatsapp-setup', used: true, expired: false } });
        renderAt('/connect/whatsapp?h=tok', 'whatsapp');
        expect(await screen.findByText('Link not usable')).toBeTruthy();
        expect(screen.getByText('Back to dConsumeri AI').getAttribute('href')).toBe('https://x.app/whatsapp-setup');
    });
});
