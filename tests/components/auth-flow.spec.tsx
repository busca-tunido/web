import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthScreen } from '@/components/auth/auth-screen';
import { EmailCheckStep } from '@/components/auth/email-check-step';
import { StudentRegisterModal } from '@/components/auth/student-register-modal';
import { LoginError } from '@/lib/api-response';
import { authService } from '@/services/auth.service';

vi.mock('@/components/auth/turnstile-challenge', () => ({
  TurnstileChallenge: ({ onToken }: { onToken: (token: string) => void }) => (
    <button type="button" onClick={() => onToken('challenge-token')}>
      Verificar
    </button>
  ),
}));

const mockLogin = vi.fn().mockResolvedValue(undefined);

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    login: mockLogin,
    setSession: vi.fn(),
    user: null,
    token: null,
    isAuthenticated: false,
    isLoading: false,
    favorites: [],
    logout: vi.fn(),
    toggleFavorite: vi.fn(),
    isFavorite: vi.fn().mockReturnValue(false),
  }),
}));

vi.mock('@/services/auth.service', () => ({
  authService: {
    checkEmailExists: vi.fn(),
    registerUser: vi.fn(),
    loginWithCredentials: vi.fn(),
    getCurrentUserProfile: vi.fn(),
    logoutSession: vi.fn(),
  },
}));

vi.mock('@/services/universities.service', () => ({
  fetchUniversities: vi.fn().mockResolvedValue({
    status: 'success',
    statusCode: 200,
    data: [
      {
        id: 'clnq4qf1b000008lb09rh84u9',
        name: 'Universidad de Chile',
        acronym: 'UCHILE',
        city: 'Santiago',
      },
    ],
  }),
}));

describe('Two-step Auth Flow & Student Register Modal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders initial email input without password field', () => {
    render(<EmailCheckStep initialEmail="alumno@uchile.cl" />);

    expect(screen.getByLabelText(/Correo institucional universitario/i)).toBeDefined();
    expect(document.querySelector('#student-password')).toBeNull();
    expect(screen.getByRole('button', { name: /Continuar/i })).toBeDefined();
    expect(screen.getByText(/Dominio institucional detectado/i)).toBeDefined();
  });

  it('executes Camino A when email exists: displays password field and Acceder button', async () => {
    vi.mocked(authService.checkEmailExists).mockResolvedValueOnce({
      status: 'success',
      statusCode: 200,
      data: { exists: true, role: 'STUDENT' },
    });

    render(<EmailCheckStep initialEmail="registrado@uchile.cl" />);

    const continueBtn = screen.getByRole('button', { name: /Continuar/i });
    await act(async () => {
      fireEvent.click(continueBtn);
    });

    await waitFor(() => {
      expect(document.querySelector('#student-password')).not.toBeNull();
    });

    const emailInput = screen.getByLabelText(/Correo institucional universitario/i) as HTMLInputElement;
    expect(emailInput.readOnly).toBe(true);

    expect(screen.getByRole('button', { name: /Acceder/i })).toBeDefined();
    expect(screen.getByText(/Cambiar correo/i)).toBeDefined();
    expect(screen.queryByText(/Registro de Estudiante/i)).toBeNull();
  });

  it('requires a Turnstile token for the next login after an API challenge', async () => {
    vi.mocked(authService.checkEmailExists).mockResolvedValueOnce({
      status: 'success',
      statusCode: 200,
      data: { exists: true, role: 'STUDENT' },
    });
    mockLogin.mockRejectedValueOnce(new LoginError({
      status: 'error',
      errorType: 'UNKNOWN_ERROR',
      statusCode: 429,
      message: 'Se requiere verificación humana.',
      requiresCaptcha: true,
    }));

    render(<EmailCheckStep initialEmail="registrado@uchile.cl" />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    const password = await screen.findByLabelText(/Contraseña/i, { selector: 'input' });
    fireEvent.change(password, { target: { value: 'TestPassword123!' } });
    const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Acceder' });
    fireEvent.click(submit);

    const verify = await screen.findByRole('button', { name: 'Verificar' });
    expect(submit.disabled).toBe(true);
    fireEvent.click(verify);
    fireEvent.click(submit);
    await waitFor(() => {
      expect(mockLogin).toHaveBeenLastCalledWith('registrado@uchile.cl', 'TestPassword123!', 'challenge-token');
    });
  });

  it('allows changing email after entering Camino A', async () => {
    vi.mocked(authService.checkEmailExists).mockResolvedValueOnce({
      status: 'success',
      statusCode: 200,
      data: { exists: true, role: 'STUDENT' },
    });

    render(<EmailCheckStep initialEmail="registrado@uchile.cl" />);

    const continueBtn = screen.getByRole('button', { name: /Continuar/i });
    await act(async () => {
      fireEvent.click(continueBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/Cambiar correo/i)).toBeDefined();
    });

    const changeEmailBtn = screen.getByText(/Cambiar correo/i);
    await act(async () => {
      fireEvent.click(changeEmailBtn);
    });

    expect(document.querySelector('#student-password')).toBeNull();
    expect(screen.getByRole('button', { name: /Continuar/i })).toBeDefined();

    const emailInput = screen.getByLabelText(/Correo institucional universitario/i) as HTMLInputElement;
    expect(emailInput.readOnly).toBe(false);
  });

  it('executes Camino B when email does not exist: opens StudentRegisterModal with prefilled email', async () => {
    vi.mocked(authService.checkEmailExists).mockResolvedValueOnce({
      status: 'success',
      statusCode: 200,
      data: {
        exists: false,
        detectedUniversity: {
          id: 'clnq4qf1b000008lb09rh84u9',
          name: 'Universidad de Chile',
          shortName: 'UCHILE',
          city: 'Santiago',
        },
      },
    });

    render(<EmailCheckStep initialEmail="nuevo.alumno@uchile.cl" />);

    const continueBtn = screen.getByRole('button', { name: /Continuar/i });
    await act(async () => {
      fireEvent.click(continueBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/Registro de Estudiante/i)).toBeDefined();
    });

    expect(document.querySelector('#student-password')).toBeNull();

    const prefilledInput = document.querySelector('#register-student-email') as HTMLInputElement;
    expect(prefilledInput).not.toBeNull();
    expect(prefilledInput.value).toBe('nuevo.alumno@uchile.cl');
    expect(prefilledInput.readOnly).toBe(true);
  });

  it('validates required fields in StudentRegisterModal before submitting', async () => {
    const handleSuccess = vi.fn();
    const handleClose = vi.fn();

    render(
      <StudentRegisterModal
        isOpen={true}
        onClose={handleClose}
        prefilledEmail="nuevo@uchile.cl"
        onSuccess={handleSuccess}
      />,
    );

    expect(screen.getByText(/Registro de Estudiante/i)).toBeDefined();
    const submitBtn = screen.getByRole('button', { name: /Completar Registro/i });

    await act(async () => {
      fireEvent.click(submitBtn);
    });

    expect(authService.registerUser).not.toHaveBeenCalled();
    expect(handleSuccess).not.toHaveBeenCalled();
  });

  it('registers student and logs in automatically on valid form submission', async () => {
    vi.mocked(authService.registerUser).mockResolvedValueOnce({
      status: 'success',
      statusCode: 201,
      data: {
        token: 'mock-jwt-token',
        user: {
          id: 'user-123',
          email: 'nuevo@uchile.cl',
          firstName: 'Carlos',
          lastName: 'Mendoza',
          role: 'STUDENT',
          isEmailVerified: true,
          createdAt: '2026-03-01T00:00:00.000Z',
          updatedAt: '2026-03-01T00:00:00.000Z',
        },
      },
    });

    const handleSuccess = vi.fn();
    const handleClose = vi.fn();

    render(
      <StudentRegisterModal
        isOpen={true}
        onClose={handleClose}
        prefilledEmail="nuevo@uchile.cl"
        detectedUniversity={{
          id: 'clnq4qf1b000008lb09rh84u9',
          name: 'Universidad de Chile',
          shortName: 'UCHILE',
          city: 'Santiago',
        }}
        onSuccess={handleSuccess}
      />,
    );

    await act(async () => {
      fireEvent.change(document.querySelector('#register-student-firstname') as HTMLInputElement, {
        target: { value: 'Carlos' },
      });
      fireEvent.change(document.querySelector('#register-student-lastname') as HTMLInputElement, {
        target: { value: 'Mendoza' },
      });
      fireEvent.change(document.querySelector('#register-student-password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
      fireEvent.change(document.querySelector('#register-student-phone') as HTMLInputElement, {
        target: { value: '+56912345678' },
      });
    });

    const submitBtn = screen.getByRole('button', { name: /Completar Registro/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(authService.registerUser).toHaveBeenCalledWith({
        email: 'nuevo@uchile.cl',
        password: 'Password123!',
        firstName: 'Carlos',
        lastName: 'Mendoza',
        phone: '+56912345678',
        universityId: 'clnq4qf1b000008lb09rh84u9',
        role: 'STUDENT',
      });
      expect(mockLogin).toHaveBeenCalledWith('nuevo@uchile.cl', 'Password123!');
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();
    });
  });

  it('displays error message when email is already registered during submission', async () => {
    vi.mocked(authService.registerUser).mockResolvedValueOnce({
      status: 'error',
      statusCode: 409,
      message: 'Conflict',
      errorType: 'CONFLICT_ERROR',
    });

    render(
      <StudentRegisterModal
        isOpen={true}
        onClose={vi.fn()}
        prefilledEmail="repetido@uchile.cl"
        detectedUniversity={{
          id: 'clnq4qf1b000008lb09rh84u9',
          name: 'Universidad de Chile',
          shortName: 'UCHILE',
          city: 'Santiago',
        }}
      />,
    );

    await act(async () => {
      fireEvent.change(document.querySelector('#register-student-firstname') as HTMLInputElement, {
        target: { value: 'Carlos' },
      });
      fireEvent.change(document.querySelector('#register-student-lastname') as HTMLInputElement, {
        target: { value: 'Mendoza' },
      });
      fireEvent.change(document.querySelector('#register-student-password') as HTMLInputElement, {
        target: { value: 'Password123!' },
      });
    });

    const submitBtn = screen.getByRole('button', { name: /Completar Registro/i });
    await act(async () => {
      fireEvent.click(submitBtn);
    });

    await waitFor(() => {
      expect(screen.getByText(/Este correo ya ha sido registrado/i)).toBeDefined();
    });
  });

  it('prefills student demo credentials by default and advances to password step', async () => {
    vi.mocked(authService.checkEmailExists).mockResolvedValueOnce({
      status: 'success',
      statusCode: 200,
      data: { exists: true, role: 'STUDENT' },
    });

    render(<EmailCheckStep />);

    const emailInput = document.querySelector('#student-email') as HTMLInputElement;
    expect(emailInput.value).toBe('estudiante.demo@uchile.cl');

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Continuar/i }));
    });

    await waitFor(() => {
      expect(authService.checkEmailExists).toHaveBeenCalledWith('estudiante.demo@uchile.cl');
      expect(document.querySelector('#student-password')).not.toBeNull();
    });

    const passwordInput = document.querySelector('#student-password') as HTMLInputElement;
    expect(passwordInput.value).toBe('Password123!');
  });

  it('prefills landlord demo credentials by default in AuthScreen modal', async () => {
    render(<AuthScreen />);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Acceso para dueños/i }));
    });

    const emailInput = (await screen.findByLabelText(/Correo del Propietario/i)) as HTMLInputElement;
    const passwordInput = document.querySelector('#landlord-password') as HTMLInputElement;
    expect(emailInput.value).toBe('propietario.demo@buscatunido.cl');
    expect(passwordInput.value).toBe('Password123!');
  });
});
