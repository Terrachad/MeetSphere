import { render, screen } from '@testing-library/react';
import { NameTag } from './NameTag';

describe('NameTag', () => {
  it('sets a name over two lines', () => {
    render(<NameTag name="Ana Ruiz" />);
    expect(screen.getByText('Ana')).toBeInTheDocument();
    expect(screen.getByText('Ruiz')).toBeInTheDocument();
  });

  it('renders one line for a one-word name', () => {
    const { container } = render(<NameTag name="Mei" />);
    expect(container.querySelectorAll('span > span')).toHaveLength(1);
  });

  it('leaves the landing spot for the live point only when asked', () => {
    const { container, rerender } = render(<NameTag name="You" />);
    expect(container.querySelector('[data-landing]')).toBeNull();
    rerender(<NameTag name="You" withLanding />);
    expect(container.querySelector('[data-landing]')).not.toBeNull();
  });

  it('can be the page heading', () => {
    render(<NameTag lines={['New', 'meeting']} as="h1" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Newmeeting');
  });
});
