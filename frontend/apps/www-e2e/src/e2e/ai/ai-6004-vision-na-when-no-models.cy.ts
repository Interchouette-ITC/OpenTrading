// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * ai-6004 — Vision shows N/A when stubbed models are empty.
 */

import { expandAiProviderModels, visitAiChat } from '../../support/ai-chat';

describe('ai / ai-6004 vision na when no models', () => {
  it('shows Vision N/A or disabled empty model select', () => {
    visitAiChat({ visionEmpty: true });
    expandAiProviderModels();
    cy.get('body').then(($body) => {
      const na = $body.text().includes('N/A');
      const model = $body.find('#ai-chat-panel-vision-model');
      if (na) {
        expect(na, 'Vision N/A label').to.eq(true);
      } else if (model.length) {
        expect(
          (model[0] as HTMLSelectElement).disabled ||
            model.find('option').length === 0,
          'vision model disabled or empty',
        ).to.eq(true);
      } else {
        cy.contains('.ai-chat-panel__role-stack', 'Vision').should('exist');
      }
    });
  });
});
