import { Alert, Table, type TableColumnsType } from 'antd';
import { Link } from 'react-router';
import { guessPath } from '../constants/routes';
import { useLineupStore } from '../store/lineupStore';
import type { Squad } from '../types';

const columns: TableColumnsType<Squad> = [
  {
    title: 'Tým',
    dataIndex: 'name',
    sorter: (a, b) => a.name.localeCompare(b.name),
    render: (name: string, record) => <Link to={guessPath(record.id)}>{name}</Link>,
  },
  {
    title: 'Soupeř',
    dataIndex: 'opponent',
    sorter: (a, b) => (a.opponent ?? '').localeCompare(b.opponent ?? ''),
  },
  { title: 'Popis zápasu', dataIndex: 'description', responsive: ['md'] },
  { title: 'Trenér', dataIndex: 'coach', responsive: ['lg'] },
  {
    title: 'Rok',
    dataIndex: 'year',
    sorter: (a, b) => Number(a.year) - Number(b.year),
    defaultSortOrder: 'descend',
  },
];

/** Tabulka sestav ze store (načítá je rodičovská stránka). */
const TeamListTable = () => {
  const lineups = useLineupStore((s) => s.lineups);
  const loading = useLineupStore((s) => s.loading);
  const error = useLineupStore((s) => s.error);

  return (
    <>
      {error && (
        <Alert
          type='error'
          showIcon
          title='Nepodařilo se načíst sestavy'
          description={error}
          style={{ marginBottom: 16 }}
        />
      )}
      <Table<Squad>
        dataSource={lineups}
        columns={columns}
        loading={loading}
        rowKey='id'
        pagination={{ pageSize: 10, hideOnSinglePage: true }}
      />
    </>
  );
};

export default TeamListTable;
