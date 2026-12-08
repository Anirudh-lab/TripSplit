import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExpensesTab from './ExpensesTab.jsx';
import ExpenseForm from '../components/ExpenseForm.jsx';
import { makeTrip, Wrap, day } from '../test/fixtures.jsx';

const chip = (name) => screen.getByRole('button', { name: new RegExp(`^\\S*\\s*${name}`) });

describe('ExpenseForm', () => {
  it('pre-selects only people who were on the trip on the expense date', async () => {
    const user = userEvent.setup();
    render(
      <Wrap trip={makeTrip()}>
        <ExpenseForm onClose={() => {}} />
      </Wrap>,
    );
    // today is Day 4: everyone, including Neha who joined today
    expect(chip('Neha')).toHaveAttribute('aria-pressed', 'true');
    const date = screen.getByLabelText('Date');
    await user.clear(date);
    await user.type(date, day(2));
    expect(chip('Aman')).toHaveAttribute('aria-pressed', 'true');
    expect(chip('Neha')).toHaveAttribute('aria-pressed', 'false');
    expect(chip('Neha')).toHaveTextContent('(not joined)');
  });

  it('stops a member from adding a late joiner to an earlier expense', async () => {
    const user = userEvent.setup();
    render(
      <Wrap trip={makeTrip()} meId="riya">
        <ExpenseForm onClose={() => {}} />
      </Wrap>,
    );
    const date = screen.getByLabelText('Date');
    await user.clear(date);
    await user.type(date, day(2));
    await user.click(chip('Neha'));
    expect(chip('Neha')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('alert')).toHaveTextContent(/Only the Trip Admin/);
  });

  it('lets the admin include a late joiner explicitly, with a visible warning', async () => {
    const user = userEvent.setup();
    render(
      <Wrap trip={makeTrip()} meId="aman">
        <ExpenseForm onClose={() => {}} />
      </Wrap>,
    );
    const date = screen.getByLabelText('Date');
    await user.clear(date);
    await user.type(date, day(2));
    await user.click(chip('Neha'));
    expect(chip('Neha')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/included explicitly by the admin/)).toBeInTheDocument();
  });

  it('shows an equal split that adds up exactly and sends integer paise', async () => {
    const user = userEvent.setup();
    const run = vi.fn(async () => true);
    render(
      <Wrap trip={makeTrip()} run={run}>
        <ExpenseForm onClose={() => {}} />
      </Wrap>,
    );
    await user.type(screen.getByLabelText('Amount'), '100');
    await user.type(screen.getByLabelText('Title'), 'Chai');
    expect(screen.getByText(/extra paise go to the first 1 person/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(run).toHaveBeenCalledOnce();
    const [method, path, body] = run.mock.calls[0];
    expect([method, path]).toEqual(['POST', '/expenses']);
    expect(body.amount).toBe(10000);
    expect(body.participants).toEqual(['aman', 'riya', 'neha']);
  });

  it('blocks saving an exact split that does not add up', async () => {
    const user = userEvent.setup();
    const run = vi.fn();
    render(
      <Wrap trip={makeTrip()} run={run}>
        <ExpenseForm onClose={() => {}} />
      </Wrap>,
    );
    await user.type(screen.getByLabelText('Amount'), '90');
    await user.type(screen.getByLabelText('Title'), 'Lunch');
    await user.click(screen.getByRole('radio', { name: 'Exact' }));
    await user.type(screen.getByLabelText('Exact amount for Aman'), '30');
    expect(screen.getByText(/left to assign/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add expense' }));
    expect(run).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/add up to/);
  });

  it('is a labelled dialog that closes with Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <Wrap trip={makeTrip()}>
        <ExpenseForm onClose={onClose} />
      </Wrap>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Add expense' });
    expect(dialog).toContainElement(document.activeElement);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
  });
});

describe('ExpensesTab', () => {
  it('shows a helpful empty state', () => {
    render(
      <Wrap trip={makeTrip()}>
        <ExpensesTab />
      </Wrap>,
    );
    expect(screen.getByText('No expenses yet')).toBeInTheDocument();
  });

  it('lists expenses as keyboard-operable buttons and shows what I owe', async () => {
    const user = userEvent.setup();
    const trip = makeTrip({
      expenses: [
        {
          id: 'e1',
          title: 'Dinner',
          amount: 30000,
          category: 'food',
          date: day(2),
          paidBy: 'aman',
          participants: ['aman', 'riya'],
          splitType: 'equal',
          createdBy: 'aman',
        },
      ],
    });
    render(
      <Wrap trip={trip}>
        <ExpensesTab />
      </Wrap>,
    );
    const row = screen.getByRole('button', { name: /Dinner/ });
    expect(within(row).getByText(/you owe/)).toBeInTheDocument();
    row.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('dialog', { name: 'Expense details' })).toBeInTheDocument();
  });

  it('filters by search text', async () => {
    const user = userEvent.setup();
    const base = {
      amount: 1000,
      category: 'food',
      date: day(2),
      paidBy: 'aman',
      participants: ['aman'],
      splitType: 'equal',
    };
    const trip = makeTrip({
      expenses: [
        { ...base, id: 'a', title: 'Dinner' },
        { ...base, id: 'b', title: 'Taxi' },
      ],
    });
    render(
      <Wrap trip={trip}>
        <ExpensesTab />
      </Wrap>,
    );
    await user.type(screen.getByLabelText('Search expenses'), 'tax');
    expect(screen.queryByRole('button', { name: /Dinner/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Taxi/ })).toBeInTheDocument();
  });
});
