import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Activity, Power, Zap, ShieldCheck, Server, AlertCircle, CheckCircle, PlusSquare, Trash2, BookOpen } from 'lucide-react';

const API_BASE = '/api';

const escapeHtml = (value) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const toInlineHtml = (text) => {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return html;
};

const MarkdownBlock = ({ html, as = 'p', className }) => {
  const Tag = as;
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: html }} />;
};

const DocRenderer = ({ content }) => {
  const elements = [];
  const lines = content.split('\n');
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index]);
        index += 1;
      }
      elements.push(
        <pre key={`code-${index}`} className="md-code"><code>{code.join('\n')}</code>{lang ? <span className="md-code-lang">{lang}</span> : null}</pre>
      );
      index += 1;
      continue;
    }

    if (line.startsWith('|') && line.endsWith('|')) {
      const rows = [];
      while (index < lines.length && lines[index].startsWith('|') && lines[index].endsWith('|')) {
        rows.push(lines[index]);
        index += 1;
      }

      const parsed = rows
        .map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()))
        .filter((row) => row.length > 0);

      const hasSeparator = parsed.length > 1 && parsed[1].every((cell) => /^:?-{3,}:?$/.test(cell));
      const header = parsed[0] || [];
      const body = hasSeparator ? parsed.slice(2) : parsed.slice(1);

      elements.push(
        <div key={`table-${index}`} className="md-table-wrap">
          <table className="md-table">
            <thead>
              <tr>{header.map((cell, i) => <th key={`th-${i}`}><span dangerouslySetInnerHTML={{ __html: toInlineHtml(cell) }} /></th>)}</tr>
            </thead>
            <tbody>
              {body.map((row, rowIdx) => (
                <tr key={`row-${rowIdx}`}>{row.map((cell, cellIdx) => <td key={`cell-${rowIdx}-${cellIdx}`}><span dangerouslySetInnerHTML={{ __html: toInlineHtml(cell) }} /></td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      const items = [];
      while (index < lines.length && (lines[index].startsWith('- ') || lines[index].startsWith('* '))) {
        items.push(lines[index].slice(2));
        index += 1;
      }
      elements.push(
        <ul key={`ul-${index}`} className="md-list">
          {items.map((item, i) => <li key={`li-${i}`} dangerouslySetInnerHTML={{ __html: toInlineHtml(item) }} />)}
        </ul>
      );
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      elements.push(<MarkdownBlock key={`h-${index}`} as={`h${level}`} className={`md-h${level}`} html={toInlineHtml(text)} />);
      index += 1;
      continue;
    }

    if (line.startsWith('> ')) {
      elements.push(<MarkdownBlock key={`q-${index}`} as="blockquote" className="md-quote" html={toInlineHtml(line.slice(2))} />);
      index += 1;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      elements.push(<hr key={`hr-${index}`} className="md-hr" />);
      index += 1;
      continue;
    }

    if (line.trim() === '') {
      index += 1;
      continue;
    }

    elements.push(<MarkdownBlock key={`p-${index}`} className="md-p" html={toInlineHtml(line)} />);
    index += 1;
  }

  return <div className="md-root">{elements}</div>;
};

const Modal = ({ isOpen, title, message, onConfirm, onCancel, type = 'confirm' }) => {
  if (!isOpen) return null;
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, backdropFilter: 'blur(4px)' }}>
      <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '16px', width: '90%', maxWidth: '450px', padding: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
          {type === 'error' || type === 'danger' ? <AlertCircle color="#ef4444" size={24} /> : <CheckCircle color="#3b82f6" size={24} />}
          <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#f1f5f9' }}>{title}</h3>
        </div>
        <p style={{ color: '#94a3b8', lineHeight: '1.6', marginBottom: '24px' }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          {(type === 'confirm' || type === 'danger') && (
            <button onClick={onCancel} style={{ background: 'transparent', border: '1px solid #334155', color: '#94a3b8', padding: '10px 20px', borderRadius: '8px', cursor: 'pointer' }}>Cancel</button>
          )}
          <button onClick={onConfirm} style={{ background: (type === 'error' || type === 'danger') ? '#ef4444' : '#2563eb', border: 'none', color: 'white', padding: '10px 24px', borderRadius: '8px', cursor: 'pointer' }}>
            {type === 'confirm' ? 'Confirm' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [view, setView] = useState('dashboard');
  const [selectedDoc, setSelectedDoc] = useState('README.md');
  const [docContent, setDocContent] = useState('');
  const [docsFiles, setDocsFiles] = useState([]);
  const [stats, setStats] = useState({});
  const [cluster, setCluster] = useState({});
  const [audit, setAudit] = useState([]);
  const [lastWriteNode, setLastWriteNode] = useState(null);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState({ isOpen: false, title: '', message: '', type: 'confirm', onConfirm: () => {} });

  const docsLabel = useMemo(() => selectedDoc.split('/').pop() || selectedDoc, [selectedDoc]);

  const showModal = (title, message, type, onConfirm) => {
    setModal({ isOpen: true, title, message, type, onConfirm: () => { onConfirm?.(); closeModal(); } });
  };

  const closeModal = () => setModal((prev) => ({ ...prev, isOpen: false }));

  const fetchDocsList = async () => {
    try {
      const response = await axios.get(`${API_BASE}/docs`);
      setDocsFiles(response.data.files || []);
    } catch (error) {
      console.error(error);
    }
  };

  const fetchData = async () => {
    try {
      const [resStats, resCluster] = await Promise.all([
        axios.get(`${API_BASE}/nodes/stats`),
        axios.get(`${API_BASE}/cluster/status`)
      ]);
      setStats(resStats.data.stats || {});
      setAudit(resStats.data.audit || []);
      setCluster(resCluster.data.status || {});
    } catch (err) {
      console.error(err);
    }
  };

  const fetchDoc = async (filename) => {
    setLoading(true);
    try {
      const res = await axios.get(`${API_BASE}/docs/${encodeURIComponent(filename)}`);
      setDocContent(res.data.content);
      setSelectedDoc(filename);
      setView('docs');
    } catch (error) {
      showModal('Error', 'Could not load document', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    fetchDocsList();

    const interval = setInterval(fetchData, 2000);
    return () => clearInterval(interval);
  }, []);

  const nodeAction = async (nodeId, action) => {
    if (action === 'wipe') {
      showModal('Confirm Wipe', `Force crash and delete all data for ${nodeId}?`, 'danger', async () => {
        await axios.post(`${API_BASE}/nodes/${nodeId}/wipe`);
        setTimeout(fetchData, 800);
      });
      return;
    }

    if (action === 'join') {
      showModal('Join Cluster', `Activate Galera on ${nodeId} and restart?`, 'confirm', async () => {
        await axios.post(`${API_BASE}/nodes/${nodeId}/join`);
        setTimeout(fetchData, 1200);
      });
      return;
    }

    try {
      await axios.post(`${API_BASE}/nodes/${nodeId}/${action}`);
      setTimeout(fetchData, 800);
    } catch (error) {
      showModal('Action Failed', error.message, 'error');
    }
  };

  const ingestData = async (nodeId) => {
    setLastWriteNode(nodeId);
    try {
      await axios.post(`${API_BASE}/ingest?nodeId=${nodeId}`);
      fetchData();
    } catch (error) {
      showModal('Error', 'Ingest failed', 'error');
    }
    setTimeout(() => setLastWriteNode(null), 1000);
  };

  const migrateStandalone = () => {
    showModal('Migrate', 'Dump standalone data and import to cluster?', 'confirm', async () => {
      setLoading(true);
      try {
        await axios.post(`${API_BASE}/cluster/migrate-standalone`);
        fetchData();
      } catch (error) {
        showModal('Error', error.message, 'error');
      } finally {
        setLoading(false);
      }
    });
  };

  const recoverCluster = () => {
    showModal('Recover Cluster', 'Force re-bootstrap sequence?', 'danger', async () => {
      setLoading(true);
      await axios.post(`${API_BASE}/cluster/recover`);
      fetchData();
      setLoading(false);
    });
  };

  const resetDatabase = () => {
    showModal('Confirm Reset', 'Wipe all user data from cluster tables?', 'confirm', async () => {
      try {
        await axios.post(`${API_BASE}/cluster/reset`);
        fetchData();
      } catch (error) {
        showModal('Reset Failed', error.message, 'error');
      }
    });
  };

  const getStatusColor = (status, sync) => {
    if (status !== 'online') return '#ef4444';
    if (sync.includes('Synced') || sync === 'Replicating') return '#10b981';
    if (sync === 'Standalone' || sync === 'OFF (Standalone)') return '#3b82f6';
    return '#f59e0b';
  };

  const NodeCard = ({ id, node }) => (
    <div style={{ background: '#1e293b', borderRadius: '15px', border: `2px solid ${lastWriteNode === id ? '#3b82f6' : '#334155'}`, overflow: 'hidden' }}>
      <div style={{ padding: '10px 15px', borderBottom: '1px solid #334155', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'rgba(255,255,255,0.02)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Server size={14} color={id.includes('standalone') ? '#3b82f6' : '#60a5fa'} />
          <span style={{ fontWeight: 'bold', textTransform: 'uppercase', fontSize: '0.75rem' }}>{id}</span>
        </div>
        <div style={{ fontSize: '0.65rem', fontWeight: 'bold', color: getStatusColor(node.status, node.sync_status) }}>{node.sync_status}</div>
      </div>
      <div style={{ padding: '15px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px' }}>
          <div style={{ textAlign: 'left' }}>
            <div style={{ color: '#94a3b8', fontSize: '0.6rem', textTransform: 'uppercase' }}>Rows</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 'bold' }}>{node.row_count}</div>
          </div>
          {id !== 'node-ro' && node.status === 'online' && (
            <button onClick={() => ingestData(id)} style={{ background: '#2563eb', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.65rem', fontWeight: 'bold' }}>+ INGEST 1</button>
          )}
          {id === 'standalone-db' && node.status === 'online' && (
            <button onClick={migrateStandalone} style={{ background: '#3b82f6', color: 'white', border: 'none', padding: '8px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.65rem', fontWeight: 'bold' }}>MIGRATE</button>
          )}
        </div>

        <div style={{ background: '#0f172a', borderRadius: '8px', padding: '8px', marginBottom: '12px', minHeight: '80px' }}>
          <table style={{ width: '100%', fontSize: '0.6rem', borderCollapse: 'collapse' }}>
            <tbody>
              {node.data && node.data.length > 0 ? node.data.map((row) => (
                <tr key={row.id} style={{ borderBottom: '1px solid #1e293b' }}>
                  <td style={{ padding: '2px', color: '#94a3b8' }}>#{row.id}</td>
                  <td style={{ padding: '2px' }}>{row.name}</td>
                </tr>
              )) : (
                <tr><td style={{ textAlign: 'center', padding: '20px', color: '#475569' }}>{node.status === 'online' ? 'Database Empty' : 'Node Offline'}</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
          <button onClick={() => nodeAction(id, 'start')} disabled={node.status === 'online'} style={{ background: '#065f46', border: 'none', borderRadius: '4px', padding: '6px 2px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', opacity: node.status === 'online' ? 0.3 : 1 }}>
            <Power size={12} color="#34d399" /><span style={{ fontSize: '0.5rem', color: '#34d399' }}>START</span>
          </button>
          <button onClick={() => nodeAction(id, 'stop')} disabled={node.status !== 'online'} style={{ background: '#78350f', border: 'none', borderRadius: '4px', padding: '6px 2px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', opacity: node.status !== 'online' ? 0.3 : 1 }}>
            <Activity size={12} color="#fbbf24" /><span style={{ fontSize: '0.5rem', color: '#fbbf24' }}>STOP</span>
          </button>
          <button onClick={() => nodeAction(id, 'crash')} disabled={node.status !== 'online'} style={{ background: '#7f1d1d', border: 'none', borderRadius: '4px', padding: '6px 2px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', opacity: node.status !== 'online' ? 0.3 : 1 }}>
            <Zap size={12} color="#f87171" /><span style={{ fontSize: '0.5rem', color: '#f87171' }}>CRASH</span>
          </button>
          <button onClick={() => nodeAction(id, 'wipe')} style={{ background: '#450a0a', border: 'none', borderRadius: '4px', padding: '6px 2px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
            <Trash2 size={12} color="#fca5a5" /><span style={{ fontSize: '0.5rem', color: '#fca5a5' }}>WIPE</span>
          </button>
        </div>

        {node.can_join && (
          <button onClick={() => nodeAction(id, 'join')} style={{ width: '100%', marginTop: '8px', background: '#4338ca', border: 'none', color: 'white', padding: '10px', borderRadius: '8px', fontSize: '0.7rem', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <PlusSquare size={16} /> JOIN CLUSTER
          </button>
        )}

        {id === 'node1' && node.status === 'offline' && (
          <button onClick={recoverCluster} style={{ width: '100%', marginTop: '8px', background: '#7f1d1d', border: '1px solid #f87171', color: '#f87171', padding: '10px', borderRadius: '8px', fontSize: '0.7rem', fontWeight: 'bold', cursor: 'pointer' }}>
            FORCE RE-BOOTSTRAP
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div style={{ padding: '20px', maxWidth: '1600px', margin: '0 auto' }}>
      <style>{`
        .md-root { color: #cbd5e1; line-height: 1.7; font-size: 0.95rem; }
        .md-root code { background: #0f172a; padding: 0.1rem 0.3rem; border-radius: 4px; font-size: 0.9em; }
        .md-h1 { color: #60a5fa; border-bottom: 2px solid #334155; padding-bottom: 10px; margin-top: 28px; }
        .md-h2 { color: #93c5fd; margin-top: 24px; border-left: 4px solid #2563eb; padding-left: 12px; }
        .md-h3 { color: #f1f5f9; margin-top: 18px; }
        .md-p { margin: 6px 0; }
        .md-list { margin: 8px 0 8px 18px; }
        .md-list li { margin-bottom: 5px; }
        .md-quote { background: #0f172a; padding: 12px; border-left: 4px solid #60a5fa; border-radius: 6px; margin: 12px 0; }
        .md-code { position: relative; background: #020617; border: 1px solid #334155; border-radius: 8px; padding: 14px; overflow: auto; margin: 12px 0; }
        .md-code-lang { position: absolute; right: 10px; top: 8px; color: #93c5fd; font-size: 0.72rem; text-transform: uppercase; }
        .md-table-wrap { overflow: auto; margin: 12px 0; }
        .md-table { width: 100%; border-collapse: collapse; min-width: 640px; }
        .md-table th, .md-table td { border: 1px solid #334155; padding: 8px 10px; text-align: left; }
        .md-table thead th { background: #0f172a; color: #e2e8f0; }
        .md-table tbody tr:nth-child(even) { background: rgba(15, 23, 42, 0.4); }
        .md-hr { border: none; border-top: 1px solid #334155; margin: 16px 0; }
        .md-root a { color: #60a5fa; text-decoration: none; }
      `}</style>

      <Modal {...modal} onCancel={closeModal} />

      <nav style={{ display: 'flex', justifyContent: 'center', gap: '15px', marginBottom: '30px', borderBottom: '1px solid #334155', paddingBottom: '15px', flexWrap: 'wrap' }}>
        <button onClick={() => setView('dashboard')} style={{ background: view === 'dashboard' ? '#2563eb' : 'transparent', color: 'white', border: '1px solid #334155', padding: '8px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>CENTER</button>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', border: '1px solid #334155', padding: '6px 10px', borderRadius: '8px' }}>
          <BookOpen size={16} color="#60a5fa" />
          <select
            value={selectedDoc}
            onChange={(event) => fetchDoc(event.target.value)}
            style={{ background: 'transparent', color: '#f1f5f9', border: 'none', outline: 'none', fontWeight: 'bold', cursor: 'pointer' }}
          >
            {docsFiles.map((file) => (
              <option key={file} value={file} style={{ background: '#0f172a', color: '#f1f5f9' }}>{file}</option>
            ))}
          </select>
          <button onClick={() => fetchDoc(selectedDoc)} style={{ background: '#1d4ed8', color: 'white', border: 'none', borderRadius: '6px', padding: '6px 10px', cursor: 'pointer' }}>OPEN</button>
        </div>
      </nav>

      {view === 'dashboard' ? (
        <>
          <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '10px', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0, fontSize: '1.5rem', color: '#60a5fa' }}>Galera Orchestrator</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button onClick={resetDatabase} style={{ background: '#334155', color: '#f8fafc', border: '1px solid #475569', padding: '8px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}>RESET DB</button>
              <div style={{ background: '#1e293b', padding: '8px 15px', borderRadius: '8px', border: '1px solid #334155', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <ShieldCheck size={18} color="#10b981" />
                <span style={{ fontSize: '0.9rem', fontWeight: 'bold' }}>Quorum Size: {cluster.wsrep_cluster_size || '0'}</span>
              </div>
            </div>
          </header>

          <main style={{ display: 'grid', gridTemplateColumns: '2.5fr 1fr', gap: '20px' }}>
            <section>
              <h4 style={{ color: '#94a3b8', fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: '10px' }}>Core Cluster</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                {['node1', 'node2', 'node3', 'node-ro'].map((id) => stats[id] && <NodeCard key={id} id={id} node={stats[id]} />)}
              </div>

              <h4 style={{ color: '#94a3b8', fontSize: '0.7rem', textTransform: 'uppercase', marginBottom: '10px' }}>Expansion & Legacy</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '15px' }}>
                {['standalone-db', 'node4', 'node5'].map((id) => stats[id] && <NodeCard key={id} id={id} node={stats[id]} />)}
              </div>
            </section>

            <aside style={{ background: '#1e293b', borderRadius: '15px', padding: '15px', height: 'calc(100vh - 200px)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: '0.8rem', color: '#60a5fa', marginBottom: '15px', fontWeight: 'bold' }}>AUDIT LOGS</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', flexGrow: 1 }}>
                {audit.map((ev) => (
                  <div key={ev.id} style={{ padding: '6px', background: '#0f172a', borderRadius: '4px', borderLeft: '3px solid #10b981', fontSize: '0.65rem' }}>
                    <strong>{ev.event_type}</strong> @ {ev.origin_node}
                  </div>
                ))}
              </div>
            </aside>
          </main>
        </>
      ) : (
        <section style={{ background: '#1e293b', padding: '30px', borderRadius: '15px', border: '1px solid #334155' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <button onClick={() => setView('dashboard')} style={{ background: '#334155', color: 'white', border: 'none', padding: '6px 14px', borderRadius: '6px', cursor: 'pointer' }}>Close</button>
            <div style={{ color: '#93c5fd', fontWeight: 'bold' }}>{docsLabel}</div>
          </div>
          {loading ? <div style={{ color: '#94a3b8' }}>Loading document...</div> : <DocRenderer content={docContent} />}
        </section>
      )}
    </div>
  );
}
