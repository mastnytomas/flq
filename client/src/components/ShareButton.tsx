import { ShareAltOutlined } from '@ant-design/icons';
import { App, Button, type ButtonProps } from 'antd';
import { shareText } from '../utils/share';

interface ShareButtonProps extends Pick<ButtonProps, 'type'> {
  /** Text se skládá až při kliknutí, aby odpovídal aktuálnímu stavu hry. */
  getText: () => string;
}

/** Tlačítko „Sdílet výsledek“ – systémové sdílení nebo kopie do schránky. */
const ShareButton = ({ getText, type = 'default' }: ShareButtonProps) => {
  const { message } = App.useApp();
  const share = async () => {
    const outcome = await shareText(getText());
    if (outcome === 'copied') message.success('Výsledek zkopírován do schránky');
    else if (outcome === 'failed') message.error('Sdílení se nepodařilo');
  };
  return (
    <Button type={type} icon={<ShareAltOutlined />} onClick={share}>
      Sdílet výsledek
    </Button>
  );
};

export default ShareButton;
