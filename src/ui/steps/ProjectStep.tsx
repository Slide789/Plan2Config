import { useTranslation } from 'react-i18next';
import { domainSchema, projectNameSchema, subnetSchema, supernetSchema, vlanSchema } from '../../core/model';
import { transitIn } from '../../core/planner';
import { AddressPlan } from '../AddressPlan';
import { useExplanations } from '../explanations';
import { CheckField, Choice, NumberField, TextField } from '../fields';
import { HowTo } from '../HowTo';
import type { ProjectState } from '../project-state';

export function ProjectStep({ project, site, setDetails, editSite }: ProjectState) {
  const { t } = useTranslation();
  const explanations = useExplanations();
  return (
    <>
      {explanations && (
        <HowTo
          steps={(['plan', 'generate', 'check'] as const).map((part) => ({
            title: t(`start.${part}.title`),
            text: t(`start.${part}.text`),
          }))}
        />
      )}
      <div className="form-grid">
        <TextField
          label={t('project.name')}
          value={project.project.name}
          schema={projectNameSchema}
          onCommit={(name) => setDetails({ name })}
        />
        <TextField
          label={t('project.supernet')}
          hint={t('project.supernetHint')}
          value={site.addressing.supernet}
          schema={supernetSchema}
          onCommit={(supernet) => editSite((draft) => (draft.addressing.supernet = supernet))}
          mono
        />
        <div className="field">
          <CheckField
            label={t('project.ssh')}
            checked={site.ssh}
            onChange={(ssh) => editSite((draft) => (draft.ssh = ssh))}
          />
          <p className="field-hint">{t('project.sshHint')}</p>
        </div>
        {site.ssh && (
          <TextField
            label={t('project.domain')}
            hint={t('project.domainHint')}
            value={project.project.domain}
            schema={domainSchema}
            onCommit={(domain) => setDetails({ domain })}
            mono
          />
        )}
      </div>
      <Choice
        legend={t('project.mode')}
        value={site.addressing.mode}
        options={(['readable', 'compact'] as const).map((mode) => ({
          value: mode,
          label: t(`project.${mode}`),
          description: t(`project.${mode}Hint`),
        }))}
        onChange={(mode) => editSite((draft) => (draft.addressing.mode = mode))}
      />
      <AddressPlan site={site} />
      <details className="more">
        <summary>{t('project.infrastructure')}</summary>
        <div className="form-grid">
          {(['native', 'parking'] as const).map((kind) => (
            <NumberField
              key={kind}
              label={t(`project.${kind}`)}
              hint={t(`project.${kind}Hint`)}
              value={site.vlans[kind]}
              schema={vlanSchema}
              onCommit={(vlan) => editSite((draft) => (draft.vlans[kind] = vlan))}
            />
          ))}
          {site.transit && (
            <TextField
              label={t('project.transit')}
              hint={t('project.transitHint')}
              value={site.transit.subnet}
              schema={subnetSchema}
              onCommit={(subnet) => editSite((draft) => (draft.transit = transitIn(subnet)))}
              mono
            />
          )}
        </div>
      </details>
    </>
  );
}
