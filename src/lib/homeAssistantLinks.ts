const owner = 'peterthepeter';
const repository = 'groly-home-assistant';
const query = new URLSearchParams({ owner, repository, category: 'integration' });

export const grolyIntegration = {
	github: `https://github.com/${owner}/${repository}`,
	hacs: `https://my.home-assistant.io/redirect/hacs_repository/?${query}`
};
