import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { Modal, Money, Empty, Button, ToastProvider, useToast } from './ui.jsx';

function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open && (
        <Modal title="Edit stop" onClose={() => setOpen(false)}>
          <input aria-label="Name" />
          <button>Save</button>
        </Modal>
      )}
    </>
  );
}

describe('Modal', () => {
  it('moves focus in, keeps Tab inside, and returns focus to the opener on Escape', async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByText('Open'));
    const dialog = screen.getByRole('dialog', { name: 'Edit stop' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toContainElement(document.activeElement);
    for (let i = 0; i < 6; i++) await user.tab();
    expect(dialog).toContainElement(document.activeElement);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Open')).toHaveFocus();
  });
});

describe('small components', () => {
  it('Money formats paise and signs balances', () => {
    render(
      <>
        <Money v={123450} currency="INR" />
        <Money v={-500} currency="INR" signed />
      </>,
    );
    expect(screen.getByText('₹1,234.50')).toBeInTheDocument();
    expect(screen.getByText('-₹5')).toHaveClass('neg');
  });

  it('Empty hides its decorative icon from screen readers', () => {
    render(
      <Empty icon="🧾" title="Nothing here">
        Add one
      </Empty>,
    );
    expect(screen.getByText('🧾')).toHaveAttribute('aria-hidden', 'true');
  });

  it('Button shows a busy state and cannot be clicked twice', async () => {
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Save
      </Button>,
    );
    const b = screen.getByRole('button');
    expect(b).toBeDisabled();
    expect(b).toHaveAttribute('aria-busy', 'true');
  });

  it('error toasts are announced as alerts', async () => {
    const user = userEvent.setup();
    function Fire() {
      const toast = useToast();
      return <button onClick={() => toast('Network error', 'error')}>Fire</button>;
    }
    render(
      <ToastProvider>
        <Fire />
      </ToastProvider>,
    );
    await user.click(screen.getByText('Fire'));
    expect(screen.getByRole('alert')).toHaveTextContent('Network error');
  });
});
