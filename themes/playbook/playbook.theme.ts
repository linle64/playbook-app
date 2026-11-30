// The playbook theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in playbook.settings.json and the generated playbook.settings.ts;
// change them with `astryx experimental theme editor set playbook ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {playbookSettings} from './playbook.settings';

export const playbookTheme = defineTheme({
  extends: playbookSettings,
  name: 'playbook',
});
