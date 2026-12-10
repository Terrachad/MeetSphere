import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToggleButton } from './ToggleButton';

describe('ToggleButton', () => {
  it('reports its state and calls back on click', async () => {
    const onToggle = vi.fn();
    render(<ToggleButton label="Mic" on iconOn={<i />} iconOff={<b />} onToggle={onToggle} shortcut="Ctrl D" />);
    const button = screen.getByRole('button', { name: /mic on/i });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('title', 'Mic (Ctrl D)');
    await userEvent.click(button);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('says off when off', () => {
    render(<ToggleButton label="Camera" on={false} iconOn={<i />} iconOff={<b />} onToggle={() => {}} />);
    expect(screen.getByRole('button', { name: /camera off/i })).toHaveAttribute('aria-pressed', 'false');
  });
});
