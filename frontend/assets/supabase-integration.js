import { getSupabase, isSupabaseConfigured } from './supabase-client.js';

const ACTIVE_KEY = 'educaif-active';
const SAVED_KEY = 'educaif-enrollments';
const DRAFTS_KEY = 'educaif-teacher-drafts';
let supabase;
let activeUser;

const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
  catch { return fallback; }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const feedback = (form, message, isError = false) => {
  const output = form.querySelector('.form-message');
  if (output) {
    output.textContent = message;
    output.classList.toggle('error', isError);
  }
};
const friendlyError = (error) => {
  const message = String(error?.message || '');
  const code = String(error?.code || error?.error_code || '');
  if (code === '42501' || /row-level security policy|permission denied/i.test(message)) {
    return 'O Supabase recusou o salvamento. Confira se seu perfil em public.profiles está como instrutor e se a política RLS da tabela instructor_drafts foi aplicada.';
  }
  if (code === '42P01' || /relation .* does not exist/i.test(message)) {
    return 'A tabela de rascunhos não foi encontrada no Supabase. Aplique a migration que cria instructor_drafts.';
  }
  if (/informe pelo menos um módulo/i.test(message)) return message;
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(message)) return 'Este e-mail já tem uma conta. Faça login.';
  if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar.';
  if (code === 'email_address_not_authorized' || /email address not authorized/i.test(message)) return 'O envio de confirmação do Supabase está limitado aos e-mails da equipe do projeto. Configure um SMTP próprio para aceitar outros endereços.';
  if (code === 'over_email_send_rate_limit' || /email rate limit exceeded|too many requests/i.test(message)) return 'O limite de envio de confirmações do Supabase foi atingido. Aguarde ou configure um SMTP próprio.';
  if (code === 'email_exists' || /user already registered|email already exists/i.test(message)) return 'Este e-mail já possui uma conta. Tente entrar ou use a recuperação de senha.';
  if (code === 'email_address_invalid' || /invalid email/i.test(message)) return 'Esse endereço de e-mail não é aceito. Confira e use um endereço válido.';
  if (/fetch|network/i.test(message)) return 'Não foi possível conectar ao Supabase. Confira a conexão e a configuração.';
  return 'Não foi possível concluir. Confira os dados e tente novamente.';
};

async function getProfile(user) {
  const fallback = {
    id: user.id,
    full_name: user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split('@')[0] || 'Pessoa estudante',
    role: user.user_metadata?.role || 'aluno',
    expertise: user.user_metadata?.expertise || '',
    bio: user.user_metadata?.bio || ''
  };
  const { data, error } = await supabase.from('profiles').select('id,full_name,role,expertise,bio').eq('id', user.id).maybeSingle();
  if (error) console.warn('Perfil EducaIF indisponível:', error.message);
  return data || fallback;
}

async function cacheUser(user) {
  if (!user) {
    activeUser = null;
    localStorage.removeItem(ACTIVE_KEY);
    if (typeof window.enhanceAccountNavigation === 'function') window.enhanceAccountNavigation();
    return null;
  }
  const profile = await getProfile(user);
  activeUser = {
    id: user.id,
    name: profile.full_name || user.email?.split('@')[0] || 'Pessoa estudante',
    email: user.email,
    role: profile.role || user.user_metadata?.role || 'aluno',
    expertise: profile.expertise || '',
    bio: profile.bio || ''
  };
  write(ACTIVE_KEY, activeUser);
  if (typeof window.enhanceAccountNavigation === 'function') window.enhanceAccountNavigation();
  await syncUserData(activeUser);
  return activeUser;
}

async function syncUserData(user) {
  const [savedResult, progressResult] = await Promise.all([
    supabase.from('saved_courses').select('course_slug,created_at').eq('user_id', user.id),
    supabase.from('course_progress').select('course_slug,progress').eq('user_id', user.id)
  ]);
  if (!savedResult.error && !progressResult.error) {
    const progressBySlug = new Map(progressResult.data.map(row => [row.course_slug, Number(row.progress)]));
    write(SAVED_KEY, savedResult.data.map(row => ({
      email: user.email,
      course: row.course_slug,
      progress: progressBySlug.get(row.course_slug) || 0
    })));
  } else {
    console.warn('Cursos salvos não foram sincronizados:', savedResult.error?.message || progressResult.error?.message);
  }

  if (user.role === 'instrutor') {
    const { data, error } = await supabase.from('instructor_drafts').select('id,title,category,audience,objective,description,modules,created_at').order('created_at', { ascending: false });
    if (!error) write(DRAFTS_KEY, data.map(draft => ({ ...draft, email: user.email, createdAt: draft.created_at })));
    else console.warn('Rascunhos não foram sincronizados:', error.message);
  }

  if (document.querySelector('#student-dashboard') && typeof window.renderStudentDashboard === 'function') window.renderStudentDashboard();
  if (document.querySelector('#instructor-dashboard') && typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();

  const courseButton = document.querySelector('#enroll-button');
  const slug = new URLSearchParams(location.search).get('id');
  if (courseButton && read(SAVED_KEY, []).some(item => item.email === user.email && item.course === slug)) {
    courseButton.textContent = 'Salvo na minha área';
    courseButton.disabled = true;
  }
}

function localDestination(role) {
  const pending = sessionStorage.getItem('educaif-pending-course');
  if (pending) return `curso.html?id=${encodeURIComponent(pending)}`;
  return role === 'instrutor' ? 'painel-instrutor.html' : 'minha-area.html';
}

function redirectAfterLogin(user) {
  const next = new URLSearchParams(location.search).get('next');
  if (next && /^[\w-]+\.html(?:\?[^#]*)?$/.test(next)) location.href = next;
  else location.href = localDestination(user.role);
}

function setBusy(form, busy) {
  const button = form.querySelector('button[type="submit"]');
  if (!button) return;
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.disabled = true;
    button.textContent = 'Aguarde…';
  } else {
    button.disabled = false;
    button.textContent = button.dataset.originalLabel || button.textContent;
  }
}

function interceptSubmit(selector, handler) {
  const form = document.querySelector(selector);
  if (!form) return;
  form.addEventListener('submit', event => {
    if (!isSupabaseConfigured()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void handler(form);
  }, true);
}

function installAuthForms() {
  interceptSubmit('#register-form', async form => {
    const data = new FormData(form);
    const password = String(data.get('password') || '');
    if (password !== data.get('confirmPassword')) {
      feedback(form, 'As senhas estão diferentes. Confira e tente novamente.', true);
      return;
    }
    setBusy(form, true);
    try {
      supabase ||= await getSupabase();
      const { data: result, error } = await supabase.auth.signUp({
        email: String(data.get('email')).trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${location.origin}${location.pathname}`,
          data: {
            full_name: String(data.get('name')).trim(),
            role: form.dataset.role,
            expertise: String(data.get('expertise') || '').trim(),
            bio: String(data.get('bio') || '').trim()
          }
        }
      });
      if (error) throw error;
      if (result.session) {
        const user = await cacheUser(result.user);
        feedback(form, `Conta criada. Bem-vindo(a), ${user.name.split(' ')[0]}!`);
        form.reset();
        setTimeout(() => { location.href = localDestination(user.role); }, 500);
      } else {
        feedback(form, 'Conta criada. Confira seu e-mail para confirmar o cadastro e depois entre na plataforma.');
        form.reset();
      }
    } catch (error) {
      feedback(form, friendlyError(error), true);
    } finally { setBusy(form, false); }
  });

  interceptSubmit('#login-form', async form => {
    const data = new FormData(form);
    setBusy(form, true);
    try {
      supabase ||= await getSupabase();
      const { data: result, error } = await supabase.auth.signInWithPassword({
        email: String(data.get('email')).trim().toLowerCase(),
        password: String(data.get('password'))
      });
      if (error) throw error;
      const user = await cacheUser(result.user);
      feedback(form, `Bem-vindo(a), ${user.name.split(' ')[0]}!`);
      setTimeout(() => redirectAfterLogin(user), 400);
    } catch (error) {
      feedback(form, friendlyError(error), true);
    } finally { setBusy(form, false); }
  });
}

async function saveCourse(courseSlug, button) {
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) {
    sessionStorage.setItem('educaif-pending-course', courseSlug);
    location.href = `login.html?next=${encodeURIComponent(`curso.html?id=${courseSlug}`)}`;
    return;
  }
  const { error } = await supabase.from('saved_courses').upsert(
    { user_id: user.id, course_slug: courseSlug },
    { onConflict: 'user_id,course_slug' }
  );
  if (error) throw error;
  const current = read(SAVED_KEY, []);
  if (!current.some(item => item.email === user.email && item.course === courseSlug)) current.push({ email: user.email, course: courseSlug, progress: 0 });
  write(SAVED_KEY, current);
  if (button) {
    button.textContent = 'Salvo na minha área';
    button.disabled = true;
  }
}

function installDataForms() {
  interceptSubmit('#contact-form', async form => {
    const data = new FormData(form);
    setBusy(form, true);
    try {
      supabase ||= await getSupabase();
      const { error } = await supabase.from('contact_messages').insert({
        name: String(data.get('name')).trim(),
        email: String(data.get('email')).trim(),
        subject: String(data.get('subject')),
        message: String(data.get('message')).trim()
      });
      if (error) throw error;
      feedback(form, 'Mensagem registrada. Obrigado por entrar em contato! O formulário não envia e-mail automático.');
      form.reset();
    } catch (error) { feedback(form, friendlyError(error), true); }
    finally { setBusy(form, false); }
  });

  document.addEventListener('click', event => {
    if (!isSupabaseConfigured()) return;
    const target = event.target instanceof Element ? event.target : null;
    const saveButton = target?.closest('#enroll-button');
    const progressButton = target?.closest('[data-progress]');
    const logoutButton = target?.closest('.nav-logout');
    if (!saveButton && !progressButton && !logoutButton) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void (async () => {
      try {
        supabase ||= await getSupabase();
        if (logoutButton) {
          await supabase.auth.signOut();
          localStorage.removeItem(ACTIVE_KEY);
          localStorage.removeItem(SAVED_KEY);
          localStorage.removeItem(DRAFTS_KEY);
          location.href = 'index.html';
          return;
        }
        if (saveButton) {
          saveButton.textContent = 'Salvando…';
          await saveCourse(new URLSearchParams(location.search).get('id'), saveButton);
          return;
        }
        if (progressButton) {
          const courseSlug = progressButton.dataset.progress;
          const { data: sessionData } = await supabase.auth.getSession();
          const user = sessionData.session?.user;
          if (!user) { location.href = 'login.html'; return; }
          const status = progressButton.closest('.progress-card')?.querySelector('.progress-card-body > p')?.textContent || '';
          const totalModules = Number(status.match(/de\s+(\d+)/)?.[1]) || 5;
          const previous = read(SAVED_KEY, []).find(item => item.email === user.email && item.course === courseSlug)?.progress || 0;
          const progress = previous >= 100 ? 0 : Math.min(100, previous + 100 / totalModules);
          const { error } = await supabase.from('course_progress').upsert(
            { user_id: user.id, course_slug: courseSlug, progress },
            { onConflict: 'user_id,course_slug' }
          );
          if (error) throw error;
          const items = read(SAVED_KEY, []);
          const item = items.find(row => row.email === user.email && row.course === courseSlug);
          if (item) item.progress = progress;
          write(SAVED_KEY, items);
          if (typeof window.renderStudentDashboard === 'function') window.renderStudentDashboard();
        }
      } catch (error) {
        console.error('Falha ao salvar no Supabase:', error);
        window.alert(friendlyError(error));
        if (saveButton?.isConnected) {
          saveButton.disabled = false;
          saveButton.textContent = 'Salvar na minha área';
        }
      } finally {
        if (saveButton?.isConnected && saveButton.textContent === 'Salvando…') saveButton.textContent = 'Salvar na minha área';
      }
    })();
  }, true);

  document.addEventListener('submit', event => {
    if (!isSupabaseConfigured()) return;
    const form = event.target.closest('#draft-course-form');
    if (!form) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void (async () => {
      const button = form.querySelector('button[type="submit"]');
      if (button) button.disabled = true;
      try {
        supabase ||= await getSupabase();
        const { data: sessionData } = await supabase.auth.getSession();
        const user = sessionData.session?.user;
        if (!user) throw new Error('Entre novamente para salvar o rascunho.');
        const data = new FormData(form);
        const moduleTitles = String(data.get('modules')).split(/\r?\n/).map(title => title.trim()).filter(Boolean);
        if (!moduleTitles.length) throw new Error('Informe pelo menos um módulo para o curso.');
        const { data: savedDraft, error } = await supabase.from('instructor_drafts').insert({
          instructor_id: user.id,
          title: String(data.get('title')).trim(),
          category: String(data.get('category')),
          audience: String(data.get('audience')).trim(),
          objective: String(data.get('objective')).trim(),
          description: String(data.get('description')).trim(),
          modules: moduleTitles.map((title, index) => ({ title, position: index + 1 }))
        }).select('id,title,category,audience,objective,description,modules,created_at').single();
        if (error) throw error;
        const account = read(ACTIVE_KEY, {});
        const drafts = read(DRAFTS_KEY, []).filter(draft => draft.email !== account.email);
        drafts.unshift({ ...savedDraft, email: account.email, createdAt: savedDraft.created_at });
        write(DRAFTS_KEY, drafts);
        form.reset();
        if (typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();
        feedback(document.querySelector('#draft-course-form'), 'Curso salvo como rascunho na sua conta. Você já pode continuar planejando os módulos.');
      } catch (error) {
        console.error('Falha ao salvar rascunho do curso:', error);
        feedback(form, friendlyError(error), true);
        if (button) button.disabled = false;
      }
    })();
  }, true);
}

async function start() {
  if (!isSupabaseConfigured()) return;
  document.querySelectorAll('.checkbox-row span').forEach(label => {
    label.textContent = 'Entendo que meus dados serão usados para criar minha conta EducaIF.';
  });
  const contactIntro = document.querySelector('.contact-layout > div > p:not(.eyebrow)');
  if (contactIntro) contactIntro.textContent = 'Envie sua dúvida ou mensagem para a equipe EducaIF.';
  const contactNote = document.querySelector('#contact-form small');
  if (contactNote) contactNote.textContent = 'A mensagem fica registrada no banco do projeto. O formulário não envia e-mail automático.';
  const draftIntro = document.querySelector('#draft-course-form .form-intro');
  if (draftIntro) draftIntro.textContent = 'Este rascunho fica salvo na sua conta EducaIF.';
  const courseNote = document.querySelector('.course-source-note');
  if (courseNote) courseNote.textContent = 'O botão EducaIF salva este curso na sua conta.';
  installAuthForms();
  installDataForms();
  try {
    supabase = await getSupabase();
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (session?.user) {
      const user = await cacheUser(session.user);
      const pending = sessionStorage.getItem('educaif-pending-course');
      if (pending && (document.querySelector('#login-form') || document.querySelector('#register-form'))) {
        await saveCourse(pending);
        sessionStorage.removeItem('educaif-pending-course');
        location.href = `curso.html?id=${encodeURIComponent(pending)}`;
      } else if (pending && location.pathname.endsWith('/curso.html')) {
        await saveCourse(pending);
        sessionStorage.removeItem('educaif-pending-course');
      }
    } else if (localStorage.getItem(ACTIVE_KEY)) {
      await cacheUser(null);
      location.reload();
    }
  } catch (error) {
    console.error('Não foi possível iniciar o Supabase EducaIF:', error);
  }
}

start();
