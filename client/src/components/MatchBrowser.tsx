import {
  Alert,
  Button,
  Card,
  Flex,
  Input,
  Select,
  Space,
  Table,
  type TableColumnsType,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
  type Competition,
  fetchCompetitions,
  fetchGames,
  type GameSummary,
  type GamesPage,
} from '../api/games';
import { matchPath, ROUTES } from '../constants/routes';

const PAGE_SIZE = 20;

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('cs-CZ', { dateStyle: 'medium' }) : '';

/** Procházení skutečných zápasů a výběr týmu, jehož sestavu chci hádat. */
const MatchBrowser = () => {
  // Filtry drží URL – dají se sdílet a fungují s tlačítkem Zpět.
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const competition = params.get('competition') ?? 'TS1';
  const season = params.get('season') ? Number(params.get('season')) : undefined;
  const q = params.get('q') ?? '';
  const page = Number(params.get('page') ?? 1);

  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [result, setResult] = useState<GamesPage>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [search, setSearch] = useState(q);

  const update = (changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchCompetitions(controller.signal)
      .then(setCompetitions)
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- indikace načítání před požadavkem
    setLoading(true);
    fetchGames({ competition, season, q, page, pageSize: PAGE_SIZE }, controller.signal)
      .then((data) => {
        setResult(data);
        setError(undefined);
      })
      .catch((e: unknown) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [competition, season, q, page]);

  // Vyhledávání týmu s malým zpožděním, ať se neposílá požadavek na každé písmeno.
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => update({ q: search.trim() }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- update závisí jen na params
  }, [search]);

  const competitionOptions = useMemo(() => {
    const option = (c: Competition) => ({
      value: c.id,
      label: c.country ? `${c.name} (${c.country})` : c.name,
    });
    return [
      { label: 'Doporučené', options: competitions.filter((c) => c.featured).map(option) },
      { label: 'Další soutěže', options: competitions.filter((c) => !c.featured).map(option) },
    ];
  }, [competitions]);

  const seasons = competitions.find((c) => c.id === competition)?.seasons ?? [];

  const columns: TableColumnsType<GameSummary> = [
    { title: 'Datum', dataIndex: 'date', width: 130, render: formatDate },
    {
      title: 'Zápas',
      key: 'match',
      render: (_, g) => (
        <Space orientation='vertical' size={0}>
          <span>
            {g.home.name} <strong>{g.score ?? '–'}</strong> {g.away.name}
          </span>
          <small style={{ opacity: 0.65 }}>
            {[g.round, g.seasonLabel].filter(Boolean).join(' · ')}
          </small>
        </Space>
      ),
    },
    {
      title: 'Hádat sestavu',
      key: 'play',
      width: 260,
      render: (_, g) => (
        <Flex gap={8} wrap>
          <Button
            size='small'
            type='primary'
            ghost
            onClick={() => navigate(matchPath(g.id, 'home'))}
          >
            {g.home.name}
          </Button>
          <Button
            size='small'
            type='primary'
            ghost
            onClick={() => navigate(matchPath(g.id, 'away'))}
          >
            {g.away.name}
          </Button>
        </Flex>
      ),
    },
  ];

  return (
    <>
      <Link to={ROUTES.INDEX}>← Zpět</Link>
      <h1 className='page-title'>Skutečné zápasy</h1>

      <Card style={{ marginBottom: 24 }}>
        <Flex gap={16} wrap align='end'>
          <label style={{ flex: '2 1 260px' }}>
            <span className='field-label'>Soutěž</span>
            <Select
              showSearch={{ optionFilterProp: 'label' }}
              value={competition}
              options={competitionOptions}
              onChange={(value) => update({ competition: value, season: undefined })}
              style={{ width: '100%' }}
              loading={!competitions.length && !error}
            />
          </label>
          <label style={{ flex: '1 1 140px' }}>
            <span className='field-label'>Sezóna</span>
            <Select
              allowClear
              placeholder='Všechny'
              value={season}
              options={seasons}
              onChange={(value) => update({ season: value })}
              style={{ width: '100%' }}
            />
          </label>
          <label style={{ flex: '2 1 220px' }}>
            <span className='field-label'>Tým</span>
            <Input.Search
              allowClear
              placeholder='např. Slavia'
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={(value) => update({ q: value.trim() })}
            />
          </label>
        </Flex>
      </Card>

      {error && (
        <Alert
          type='error'
          showIcon
          title='Zápasy se nepodařilo načíst'
          description={error}
          style={{ marginBottom: 16 }}
        />
      )}

      <Table<GameSummary>
        rowKey='id'
        columns={columns}
        dataSource={result?.data}
        loading={loading}
        scroll={{ x: 640 }}
        pagination={{
          current: page,
          pageSize: PAGE_SIZE,
          total: result?.total,
          showSizeChanger: false,
          showTotal: (total) => `${total.toLocaleString('cs-CZ')} zápasů`,
          onChange: (p) => update({ page: p }),
        }}
      />
    </>
  );
};

export default MatchBrowser;
