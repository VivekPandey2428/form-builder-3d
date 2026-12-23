import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

const names = () => [...document.querySelectorAll('.pick b')].map(b => b.textContent);
beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('builder, without 3D', () => {
  it('adds, renames, moves, removes and restores a field by keyboard', async () => {
    const user = userEvent.setup(); render(<App />);
    await user.click(screen.getByRole('button', { name: 'Blank' })); await user.click(screen.getByRole('button', { name: 'Text' })); await user.click(screen.getByRole('button', { name: 'Email' }));
    await vi.waitFor(() => expect(screen.getByLabelText('Label')).toHaveFocus()); await user.keyboard('Work email'); expect(names()).toEqual(['Text', 'Work email']);
    screen.getByRole('button', { name: /^Work email/ }).focus(); await user.keyboard('{Alt>}{ArrowUp}{/Alt}'); expect(names()).toEqual(['Work email', 'Text']);
    await user.click(screen.getByRole('button', { name: 'Remove field' })); expect(names()).toEqual(['Text']);
    await user.click(screen.getByRole('button', { name: 'Undo' })); expect(names()).toEqual(['Work email', 'Text']);
  });
  it('keeps the form after a reload', async () => {
    const user = userEvent.setup(); render(<App />); await user.click(screen.getByRole('button', { name: 'Loan application' })); cleanup(); render(<App />);
    expect(screen.getByLabelText('Form name')).toHaveValue('Loan application');
  });
  it('lets you type a new option on its own line', async () => {
    const user = userEvent.setup(); render(<App />); await user.click(screen.getByRole('button', { name: /^Residency/ }));
    await user.type(screen.getByLabelText('Options, one per line'), '{Enter}Other'); await user.click(screen.getByRole('button', { name: 'Try it' }));
    expect(within(screen.getByLabelText('Residency')).getAllByRole('option').map(o => o.textContent)).toEqual(['Choose one', 'Resident Indian', 'NRI', 'Other']);
  });
  it('reveals PAN by rule, focuses the first error, then passes', async () => {
    const user = userEvent.setup(); render(<App />); await user.click(screen.getByRole('button', { name: 'Try it' }));
    await user.click(screen.getByRole('button', { name: 'Submit' })); expect(screen.getByLabelText('Full name')).toHaveFocus(); expect(screen.getByLabelText('Full name')).toHaveAccessibleDescription('Enter full name');
    await user.type(screen.getByLabelText('Full name'), 'Meera'); await user.type(screen.getByLabelText('Email'), 'm@example.com'); await user.selectOptions(screen.getByLabelText('Residency'), 'Resident Indian');
    expect(screen.queryByLabelText('PAN')).toBeNull(); await user.type(screen.getByLabelText('Annual income (₹)'), '800000'); await user.type(screen.getByLabelText('PAN'), 'abcde1234f');
    await user.upload(screen.getByLabelText('Address proof'), new File(['x'], 'bill.pdf')); await user.click(screen.getByLabelText(/I confirm/)); await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(screen.getByText(/All 7 answers pass/)).toBeInTheDocument();
  });
});
