import { expect, it } from 'vitest';
import { grolyIntegration } from './homeAssistantLinks';

it('opens the published integration in HACS using only public repository details', () => {
	expect(grolyIntegration).toEqual({
		github: 'https://github.com/peterthepeter/groly-home-assistant',
		hacs: 'https://my.home-assistant.io/redirect/hacs_repository/?owner=peterthepeter&repository=groly-home-assistant&category=integration'
	});
});
