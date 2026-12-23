import {
  Background,
  ConnectionMode,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  assignedPorts,
  deviceOf,
  gatewayRouter,
  hostnameSchema,
  linesOf,
  linksOf,
  routingDevice,
  siteLinksOf,
  vpnPeersOf,
  wanPort,
  type Device,
  type Link,
  type ProjectFile,
  type Site,
} from '../../core/model';
import { connectDevices, removeDevice, setDeviceCount } from '../../core/planner';
import { portsOf, profileOf, PROFILES } from '../../core/profiles';
import { layoutDevices, shortPort } from '../diagram-layout';
import { SelectField, TextField } from '../fields';
import { Icon } from '../Icon';
import type { ProjectState } from '../project-state';
import { ZoneTag } from '../ZoneTag';

const INTERNET = 'internet';
const switchModels = PROFILES.filter((profile) => profile.kind === 'switch');

/** hasLines: the router has connections to other sites. */
type DeviceNode = Node<{ site: Site; deviceId: string; hasLines: boolean }, 'device'>;
type InternetNode = Node<{ label: string }, 'internet'>;
type OtherSiteNode = Node<{ name: string; router: string }, 'otherSite'>;
type DiagramNode = DeviceNode | InternetNode | OtherSiteNode;

function DeviceBox({ data: { site, deviceId, hasLines } }: NodeProps<DeviceNode>) {
  const device = site.devices.find((candidate) => candidate.id === deviceId);
  if (!device) return null;
  const zones = site.zones.filter((zone) =>
    site.portAssignments.some((assignment) => assignment.device === deviceId && assignment.zone === zone.id),
  );
  return (
    <div className={`diagram-device diagram-${device.role}`}>
      <Handle type="target" position={Position.Top} />
      <Icon name={profileOf(device).kind} />
      <strong>{device.hostname}</strong>
      <span>{profileOf(device).displayName}</span>
      {zones.length > 0 && (
        <span className="diagram-zones">
          {zones.map((zone) => (
            <ZoneTag key={zone.id} site={site} zoneId={zone.id} />
          ))}
        </span>
      )}
      <Handle type="source" position={Position.Bottom} />
      {hasLines && <Handle id="sites" type="source" position={Position.Right} isConnectable={false} />}
    </div>
  );
}

function OtherSiteBox({ data: { name, router } }: NodeProps<OtherSiteNode>) {
  return (
    <div className="diagram-device diagram-site">
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <Icon name="sites" />
      <strong>{name}</strong>
      <span>{router}</span>
    </div>
  );
}

function InternetBox({ data }: NodeProps<InternetNode>) {
  return (
    <div className="diagram-internet">
      {data.label}
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { device: DeviceBox, internet: InternetBox, otherSite: OtherSiteBox };

function buildNodes(project: ProjectFile, site: Site, internetLabel: string): DiagramNode[] {
  const positions = layoutDevices(site);
  const router = gatewayRouter(site);
  const connections = siteLinksOf(project, site.id);
  const nodes: DiagramNode[] = site.devices.map((device) => ({
    id: device.id,
    type: 'device',
    position: positions[device.id] ?? { x: 0, y: 0 },
    // Nodes are placed by their centre, so boxes of different width line up.
    origin: [0.5, 0],
    data: { site, deviceId: device.id, hasLines: device.id === router?.id && connections.length > 0 },
    deletable: false,
    ariaLabel: device.hostname,
  }));
  if (router) {
    const { x, y } = positions[router.id]!;
    nodes.push({
      id: INTERNET,
      type: 'internet',
      position: { x, y: y - 130 },
      origin: [0.5, 0],
      data: { label: internetLabel },
      draggable: false,
      selectable: false,
      focusable: false,
      deletable: false,
    });
    connections.forEach(({ peer }, index) =>
      nodes.push({
        id: `site-${peer.id}`,
        type: 'otherSite',
        position: { x: x + 380, y: y + index * 90 },
        origin: [0.5, 0],
        data: { name: peer.name, router: gatewayRouter(peer)?.hostname ?? '' },
        draggable: false,
        selectable: false,
        focusable: false,
        deletable: false,
      }),
    );
  }
  return nodes;
}

/** The link itself, or all links of its bundle. */
const cablesOf = (site: Site, link: Link): Link[] =>
  link.bundle === undefined ? [link] : site.links.filter((other) => other.bundle === link.bundle);

function buildEdges(project: ProjectFile, site: Site, selected: string | undefined): Edge[] {
  const positions = layoutDevices(site);
  const edges: Edge[] = site.links.flatMap((link, index) => {
    const cables = cablesOf(site, link);
    if (cables[0] !== link) return []; // a bundle is drawn once
    // Lines run from the upper to the lower device.
    const isDown = (positions[link.a.device]?.y ?? 0) <= (positions[link.b.device]?.y ?? 0);
    const [upper, lower] = isDown ? [link.a, link.b] : [link.b, link.a];
    const id = `link-${index}`;
    const names = [upper, lower].map(({ device }) => deviceOf(site, device).hostname);
    return {
      id,
      source: upper.device,
      target: lower.device,
      label: cables
        .map(({ a, b }) => (isDown ? [a, b] : [b, a]).map(({ port }) => shortPort(port)).join(' – '))
        .join(' + '),
      labelBgPadding: [8, 4],
      labelBgBorderRadius: 8,
      className: cables.length > 1 ? 'link-bundle' : `link-${link.type}`,
      ariaLabel: names.join(' – '),
      selected: selected === id,
    };
  });
  const router = gatewayRouter(site);
  if (router) {
    edges.push({
      id: 'wan',
      source: INTERNET,
      target: router.id,
      label: shortPort(wanPort(site) ?? ''),
      className: 'link-wan',
      selectable: false,
      focusable: false,
      deletable: false,
    });
    const lines = linesOf(project, site);
    for (const { link, peer } of siteLinksOf(project, site.id)) {
      edges.push({
        id: `line-${peer.id}`,
        source: router.id,
        sourceHandle: 'sites',
        target: `site-${peer.id}`,
        label: link.type === 'vpn' ? 'VPN' : shortPort(lines.find((line) => line.link === link)?.port ?? '?'),
        className: `link-${link.type}`,
        selectable: false,
        focusable: false,
        deletable: false,
      });
    }
  }
  return edges;
}

export function DiagramStep({ project, site, setSite, editSite }: ProjectState) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [model, setModel] = useState(switchModels[0]!.id);
  // Only what React Flow has to remember: measured sizes and the position while dragging.
  const [view, setView] = useState<Record<string, DiagramNode>>({});

  const nodes = useMemo(
    () =>
      buildNodes(project, site, t('diagram.internet')).map((node) => {
        const known = view[node.id];
        if (!known) return node;
        return {
          ...node,
          selected: node.id === selected,
          ...(known.measured ? { measured: known.measured } : {}),
          ...(known.dragging ? { position: known.position, dragging: true } : {}),
        };
      }),
    [project, site, view, selected, t],
  );
  const edges = useMemo(() => buildEdges(project, site, selected), [project, site, selected]);

  const onNodesChange = (changes: NodeChangeset<DiagramNode>) => {
    setView(Object.fromEntries(changes.applyTo(nodes).map((node) => [node.id, node])));
    // The new place is saved when the mouse button is released or after an arrow key.
    const moved = changes.getByType('position').filter((change) => change.position && !change.dragging);
    if (moved.length === 0) return;
    editSite((draft) => {
      for (const { id, position } of moved) {
        const device = draft.devices.find((candidate) => candidate.id === id);
        if (device && position) device.position = { x: Math.round(position.x), y: Math.round(position.y) };
      }
    });
  };

  const removeLink = (edgeId: string) => {
    const index = Number(edgeId.replace('link-', ''));
    setSelected(undefined);
    const cables = cablesOf(site, site.links[index]!);
    setSite({ ...site, links: site.links.filter((link) => !cables.includes(link)) });
  };

  const connect = (from: string, to: string) => {
    if (from === to || ![from, to].every((id) => site.devices.some((device) => device.id === id))) return;
    const link = connectDevices(site, from, to);
    const names = { a: deviceOf(site, from).hostname, b: deviceOf(site, to).hostname };
    setProblem(link ? undefined : t('diagram.noPort', names));
    if (link) setSite({ ...site, links: [...site.links, link] });
  };

  return (
    <>
      <div className="diagram">
        <ReactFlow
          aria-label={t('diagram.label')}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          connectionMode={ConnectionMode.Loose}
          forceColorMode="light"
          fitView
          fitViewOptions={{ padding: '8%', maxZoom: 1.1 }}
          minZoom={0.2}
          preventScrolling={false}
          deleteKeyCode={['Delete', 'Backspace']}
          onNodesChange={onNodesChange}
          onSelectionChange={({ nodes: [node], edges: [edge] }) => {
            const next = node?.id ?? edge?.id;
            if (next !== undefined) setSelected(next);
          }}
          onNodeClick={(_event, node) => setSelected(node.id)}
          onEdgeClick={(_event, edge) => setSelected(edge.id)}
          onPaneClick={() => setSelected(undefined)}
          onEdgesDelete={([edge]) => edge && removeLink(edge.id)}
          onConnect={({ source, target }) => connect(source, target)}
          ariaLabelConfig={{
            'node.a11yDescription.default': t('diagram.a11y.node'),
            'node.a11yDescription.keyboardDisabled': t('diagram.a11y.node'),
            'node.a11yDescription.ariaLiveMessage': ({ x, y }) => t('diagram.a11y.moved', { x, y }),
            'edge.a11yDescription.default': t('diagram.a11y.edge'),
            'controls.ariaLabel': t('diagram.a11y.controls'),
            'controls.zoomIn.ariaLabel': t('diagram.a11y.zoomIn'),
            'controls.zoomOut.ariaLabel': t('diagram.a11y.zoomOut'),
            'controls.fitView.ariaLabel': t('diagram.a11y.fit'),
            'handle.ariaLabel': t('diagram.a11y.handle'),
          }}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
      <ul className="legend" aria-label={t('diagram.legend')}>
        <li className="legend-trunk">{t('diagram.legendTrunk')}</li>
        {site.links.some((link) => link.type === 'routed') && (
          <li className="legend-routed">{t('diagram.legendRouted')}</li>
        )}
        {site.links.some((link) => link.bundle !== undefined) && (
          <li className="legend-bundle">{t('diagram.legendBundle')}</li>
        )}
        {linesOf(project, site).length > 0 && <li className="legend-line">{t('diagram.legendLine')}</li>}
        {vpnPeersOf(project, site).length > 0 && <li className="legend-vpn">{t('diagram.legendVpn')}</li>}
        <li className="legend-wan">{t('diagram.legendWan')}</li>
        <li>{t('diagram.legendPorts')}</li>
      </ul>
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <Selection
        key={selected}
        project={project}
        site={site}
        selected={selected}
        editSite={editSite}
        onRemoveLink={removeLink}
        onRemoveDevice={(id) => {
          setSelected(undefined);
          setSite(removeDevice(site, id));
        }}
      />
      <section>
        <h2>{t('diagram.add')}</h2>
        <div className="diagram-add">
          <SelectField
            label={t('diagram.addModel')}
            value={model}
            options={switchModels.map((profile) => ({ value: profile.id, label: profile.displayName }))}
            onChange={setModel}
          />
          <button
            type="button"
            onClick={() => {
              const count = site.devices.filter((device) => device.profile === model).length;
              setSite(setDeviceCount(site, model, count + 1));
            }}
          >
            {t('diagram.addButton')}
          </button>
          <button
            type="button"
            className="quiet"
            onClick={() => editSite((draft) => draft.devices.forEach((device) => delete device.position))}
          >
            {t('diagram.arrange')}
          </button>
        </div>
      </section>
    </>
  );
}

interface SelectionProps {
  project: ProjectFile;
  site: Site;
  selected: string | undefined;
  editSite: ProjectState['editSite'];
  onRemoveLink: (edgeId: string) => void;
  onRemoveDevice: (id: string) => void;
}

function Selection({ project, site, selected, editSite, onRemoveLink, onRemoveDevice }: SelectionProps) {
  const { t } = useTranslation();
  const device = site.devices.find((candidate) => candidate.id === selected);
  const link = selected?.startsWith('link-') ? site.links[Number(selected.replace('link-', ''))] : undefined;

  if (device) {
    const devices = project.sites.flatMap((candidate) => candidate.devices);
    const isTaken = (name: string) =>
      devices.some((other) => other.id !== device.id && other.hostname.toUpperCase() === name.toUpperCase())
        ? 'nameTaken'
        : undefined;
    return (
      <section aria-label={t('diagram.selectedDevice', { name: device.hostname })}>
        <h2>{t('diagram.selectedDevice', { name: device.hostname })}</h2>
        <DeviceFacts site={site} device={device} />
        <div className="diagram-add">
          <TextField
            label={t('diagram.hostname')}
            value={device.hostname}
            schema={hostnameSchema}
            validate={isTaken}
            onCommit={(hostname) =>
              editSite((draft) => (draft.devices.find(({ id }) => id === device.id)!.hostname = hostname))
            }
          />
          <button type="button" onClick={() => onRemoveDevice(device.id)}>
            {t('diagram.removeDevice', { name: device.hostname })}
          </button>
        </div>
      </section>
    );
  }
  if (link && selected) {
    const names = { a: deviceOf(site, link.a.device).hostname, b: deviceOf(site, link.b.device).hostname };
    return (
      <section aria-label={t('diagram.selectedLink', names)}>
        <h2>{t('diagram.selectedLink', names)}</h2>
        {cablesOf(site, link).map(({ a, b }) => (
          <p key={a.port}>{t('diagram.linkPorts', { portA: a.port, portB: b.port })}</p>
        ))}
        <p>{t('diagram.linkHint')}</p>
        <div className="button-row">
          <button type="button" onClick={() => onRemoveLink(selected)}>
            {t('ports.removeLink')}
          </button>
        </div>
      </section>
    );
  }
  return <p className="note">{t('diagram.selectHint')}</p>;
}

function DeviceFacts({ site, device }: { site: Site; device: Device }) {
  const { t } = useTranslation();
  const assignments = site.portAssignments.filter((assignment) => assignment.device === device.id);
  const zones = site.zones.filter((zone) => assignments.some((assignment) => assignment.zone === zone.id));
  const isRouter = device.role === 'gateway';
  const used = new Set([
    ...assignments.flatMap(assignedPorts),
    ...linksOf(site, device.id).map(({ own }) => own.port),
    ...(isRouter ? [wanPort(site)].filter((port) => port !== undefined) : []),
  ]).size;
  const role = isRouter && routingDevice(site)?.id === device.id ? 'gatewayRouting' : device.role;
  return (
    <dl className="facts">
      <div>
        <dt>{t('diagram.model')}</dt>
        <dd>{profileOf(device).displayName}</dd>
      </div>
      <div>
        <dt>{t('diagram.role')}</dt>
        <dd>{t(`devices.roles.${role}`)}</dd>
      </div>
      <div>
        <dt>{t('diagram.portsUsed')}</dt>
        <dd>{t('addressPlan.usage', { used, total: portsOf(profileOf(device)).length })}</dd>
      </div>
      {device.managementIp && (
        <div>
          <dt>{t('devices.managementIp')}</dt>
          <dd className="mono">{device.managementIp}</dd>
        </div>
      )}
      {zones.length > 0 && (
        <div>
          <dt>{t('diagram.zones')}</dt>
          <dd className="path-zones">
            {zones.map((zone) => (
              <ZoneTag key={zone.id} site={site} zoneId={zone.id} />
            ))}
          </dd>
        </div>
      )}
    </dl>
  );
}
