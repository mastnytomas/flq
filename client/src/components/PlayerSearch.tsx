import { AutoComplete, Flex, type GetRef, Typography } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { type PlayerOption, searchPlayers } from '../api/quiz';

interface PlayerSearchProps {
  onPick: (player: PlayerOption) => void;
  placeholder?: string;
  /** Po zobrazení rovnou zaměří pole (např. v dialogu). */
  focusOnMount?: boolean;
}

/** Našeptávač hráčů – dotazuje server s malým zpožděním. */
const PlayerSearch = ({
  onPick,
  placeholder = 'Začni psát jméno hráče…',
  focusOnMount,
}: PlayerSearchProps) => {
  const [text, setText] = useState('');
  const [options, setOptions] = useState<PlayerOption[]>([]);
  const controller = useRef<AbortController | null>(null);
  const input = useRef<GetRef<typeof AutoComplete>>(null);

  useEffect(() => {
    if (focusOnMount) input.current?.focus();
  }, [focusOnMount]);

  useEffect(() => {
    const q = text.trim();
    const timer = setTimeout(() => {
      controller.current?.abort();
      if (q.length < 2) {
        setOptions([]);
        return;
      }
      controller.current = new AbortController();
      searchPlayers(q, controller.current.signal)
        .then(setOptions)
        .catch(() => undefined);
    }, 200);
    return () => clearTimeout(timer);
  }, [text]);

  const items = useMemo(
    () =>
      options.map((p) => ({
        value: String(p.id),
        label: (
          <Flex justify='space-between' gap={8}>
            <span>{p.name}</span>
            <Typography.Text type='secondary'>
              {[p.country, p.born].filter(Boolean).join(', ')}
            </Typography.Text>
          </Flex>
        ),
        player: p,
      })),
    [options],
  );

  return (
    <AutoComplete
      ref={input}
      value={text}
      options={items}
      filterOption={false}
      onChange={setText}
      onSelect={(_, option) => {
        onPick(option.player);
        setText('');
        setOptions([]);
      }}
      placeholder={placeholder}
      style={{ width: '100%' }}
      aria-label='Jméno hráče'
    />
  );
};

export default PlayerSearch;
