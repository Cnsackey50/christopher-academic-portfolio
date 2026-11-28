const crypto = require('node:crypto');

module.exports = (req, res) => {
    const origin = process.env.SITE_ORIGIN;
    const id = process.env.GITHUB_CLIENT_ID;

    if (!origin || !id) {
        return res.status(503).send(
            'CMS authentication is not configured.'
        );
    }

    const state = crypto.randomBytes(32).toString('hex');

    res.setHeader('Cache-Control', 'no-store');

    res.setHeader(
        'Set-Cookie',
        `cms_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/api; Max-Age=600`
    );

    const url = new URL(
        'https://github.com/login/oauth/authorize'
    );

    url.search = new URLSearchParams({
        client_id: id,
        redirect_uri: origin + '/api/callback',
        scope: 'public_repo',
        state
    }).toString();

    res.redirect(302, url.toString());
};
