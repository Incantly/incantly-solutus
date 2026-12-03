/** The examples page's entry (`examples.html`, .kiro/specs/studio-landing R4). */
import { mountExamplesPage } from './examples-page';

const root = document.getElementById('app');
if (root) mountExamplesPage(root, { search: location.search });
