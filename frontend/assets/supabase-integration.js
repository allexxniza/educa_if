import { getSupabase, isSupabaseConfigured } from './supabase-client.js';

const ACTIVE_KEY = 'educaif-active';
const SAVED_KEY = 'educaif-enrollments';
const DRAFTS_KEY = 'educaif-teacher-drafts';
const COMMUNITY_ENROLLMENTS_KEY = 'educaif-community-enrollments';
const PENDING_COMMUNITY_ENROLLMENT_KEY = 'educaif-pending-community-enrollment';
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
  if (
    code === 'PGRST204' || code === '42703' ||
    /could not find the .* column|column .* does not exist|schema cache.*column/i.test(message)
  ) {
    return 'O banco ainda não tem os campos do construtor de cursos. No Supabase, abra o SQL Editor e execute o arquivo backend/supabase/migrations/202612010003_instructor_course_builder.sql.';
  }
  if ((code === '42501' || /row-level security policy|permission denied/i.test(message)) && /course_enrollments/i.test(message)) {
    return 'A matrícula exige uma conta cadastrada como aluno. Confira também se a migration de matrículas foi executada no Supabase.';
  }
  if (code === '42501' || /row-level security policy|permission denied/i.test(message)) {
    return 'O Supabase recusou o salvamento. Confira se seu perfil em public.profiles está como instrutor e se a política RLS da tabela instructor_drafts foi aplicada.';
  }
  if ((code === '42P01' || code === 'PGRST205') && /course_enrollments/i.test(message)) {
    return 'A tabela de matrículas ainda não existe. Execute a migration 202612030001_community_course_enrollments.sql no SQL Editor do Supabase.';
  }
  if (code === '42P01' || /relation .* does not exist|table .* not found/i.test(message)) {
    return 'A tabela de rascunhos não foi encontrada no Supabase. Aplique a migration que cria instructor_drafts.';
  }
  if (/informe pelo menos um módulo|preencha o título e o conteúdo|entre novamente para salvar/i.test(message)) return message;
  if (code === '23502' || /not-null constraint/i.test(message)) {
    return 'Faltam dados obrigatórios. Confira título, área, público, objetivo, apresentação e o título e conteúdo de cada módulo.';
  }
  if (code === '23503' || /foreign key constraint/i.test(message)) {
    return 'O perfil do instrutor não foi encontrado no banco. Saia da conta, entre novamente e tente salvar.';
  }
  if (code === 'PGRST116') {
    return 'O Supabase não retornou o curso salvo. Confira se você está editando um rascunho da sua própria conta e se as políticas RLS foram aplicadas.';
  }
  if (/invalid login credentials/i.test(message)) return 'E-mail ou senha incorretos.';
  if (/already registered/i.test(message)) return 'Este e-mail já tem uma conta. Faça login.';
  if (/email not confirmed/i.test(message)) return 'Confirme seu e-mail antes de entrar.';
  if (code === 'email_address_not_authorized' || /email address not authorized/i.test(message)) return 'O envio de confirmação do Supabase está limitado aos e-mails da equipe do projeto. Configure um SMTP próprio para aceitar outros endereços.';
  if (code === 'over_email_send_rate_limit' || /email rate limit exceeded|too many requests/i.test(message)) return 'O limite de envio de confirmações do Supabase foi atingido. Aguarde ou configure um SMTP próprio.';
  if (code === 'email_exists' || /user already registered|email already exists/i.test(message)) return 'Este e-mail já possui uma conta. Tente entrar ou use a recuperação de senha.';
  if (code === 'email_address_invalid' || /invalid email/i.test(message)) return 'Esse endereço de e-mail não é aceito. Confira e use um endereço válido.';
  if (/fetch|network/i.test(message)) return 'Não foi possível conectar ao Supabase. Confira a conexão e a configuração.';
  const detail = [code, message].filter(Boolean).join(' — ');
  return detail
    ? `O Supabase não concluiu o salvamento (${detail}). Confira o Console do navegador para ver os detalhes.`
    : 'Não foi possível concluir. Confira os dados e tente novamente. Abra o Console do navegador (F12) para ver o erro detalhado.';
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
    const { data, error } = await supabase.from('instructor_drafts').select('id,title,category,audience,objective,description,modules,status,created_at').eq('instructor_id', user.id).order('created_at', { ascending: false });
    if (!error) write(DRAFTS_KEY, data.map(draft => ({ ...draft, email: user.email, createdAt: draft.created_at })));
    else console.warn('Rascunhos não foram sincronizados:', error.message);
  }

  if (user.role === 'aluno') {
    const { data: enrollments, error: enrollmentError } = await supabase
      .from('course_enrollments').select('course_id,enrolled_at').eq('student_id', user.id);
    if (enrollmentError) {
      console.warn('Matrículas de cursos da comunidade não foram sincronizadas:', enrollmentError.message);
    } else if (!enrollments.length) {
      write(COMMUNITY_ENROLLMENTS_KEY, []);
    } else {
      const { data: courses, error: coursesError } = await supabase.from('instructor_drafts')
        .select('id,title,category,audience,objective,description,modules,status,created_at')
        .in('id', enrollments.map(item => item.course_id)).eq('status', 'publicado');
      if (coursesError) console.warn('Cursos matriculados não foram carregados:', coursesError.message);
      else write(COMMUNITY_ENROLLMENTS_KEY, courses.map(course => ({
        ...course,
        enrolled_at: enrollments.find(item => item.course_id === course.id)?.enrolled_at
      })));
    }
  }

  if (document.querySelector('#student-dashboard') && typeof window.renderStudentDashboard === 'function') window.renderStudentDashboard();
  if (document.querySelector('#instructor-dashboard') && typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();

  const courseButton = document.querySelector('#enroll-button');
  const slug = new URLSearchParams(location.search).get('id');
  if (courseButton && read(SAVED_KEY, []).some(item => item.email === user.email && item.course === slug)) {
    courseButton.textContent = 'Salvo na minha área';
    courseButton.disabled = true;
  }
  const communityButton = document.querySelector('#community-enroll-button');
  if (communityButton && read(COMMUNITY_ENROLLMENTS_KEY, []).some(course => course.id === communityButton.dataset.courseId)) {
    communityButton.textContent = 'Você já está matriculado';
    communityButton.disabled = true;
    const link = document.querySelector('#community-enrollment-dashboard-link');
    if (link) link.hidden = false;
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

async function enrollCommunityCourse(courseId, button) {
  const { data: sessionData } = await supabase.auth.getSession();
  const user = sessionData.session?.user;
  if (!user) {
    sessionStorage.setItem(PENDING_COMMUNITY_ENROLLMENT_KEY, courseId);
    location.href = `login.html?next=${encodeURIComponent(`curso.html?id=${courseId}`)}`;
    return;
  }
  const profile = await getProfile(user);
  if (profile.role !== 'aluno') throw new Error('A matrícula está disponível para contas de aluno.');
  const { error } = await supabase.from('course_enrollments').insert(
    { student_id: user.id, course_id: courseId }
  );
  if (error && error.code !== '23505') throw error;
  await syncUserData({ id: user.id, email: user.email, role: profile.role });
  if (button) {
    button.textContent = 'Você já está matriculado';
    button.disabled = true;
  }
  const link = document.querySelector('#community-enrollment-dashboard-link');
  if (link) link.hidden = false;
  window.alert('Matrícula realizada! O curso está na sua área de aluno.');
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
    const publishButton = target?.closest('[data-publish-draft]');
    const deleteDraftButton = target?.closest('[data-delete-draft]');
    const communityEnrollButton = target?.closest('#community-enroll-button');
    if (!saveButton && !progressButton && !logoutButton && !publishButton && !deleteDraftButton && !communityEnrollButton) return;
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
        if (communityEnrollButton) {
          communityEnrollButton.disabled = true;
          await enrollCommunityCourse(communityEnrollButton.dataset.courseId, communityEnrollButton);
          return;
        }
        if (deleteDraftButton) {
          const { data: sessionData } = await supabase.auth.getSession();
          const user = sessionData.session?.user;
          if (!user) throw new Error('Entre novamente como instrutor para desistir do curso.');
          const draft = read(DRAFTS_KEY, []).find(item => String(item.id) === deleteDraftButton.dataset.deleteDraft);
          if (!draft) throw new Error('Não encontrei este curso na sua conta. Atualize o painel e tente novamente.');
          if (!window.confirm(`Desistir de "${draft.title}"? O curso e seus módulos serão excluídos permanentemente.`)) return;
          const { error } = await supabase.from('instructor_drafts')
            .delete()
            .eq('id', draft.id)
            .eq('instructor_id', user.id);
          if (error) throw error;
          await refreshInstructorDrafts(user);
          await loadPublishedCatalog();
          if (typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();
          window.alert('Curso e módulos excluídos.');
          return;
        }
        if (publishButton) {
          const { data: sessionData } = await supabase.auth.getSession();
          const user = sessionData.session?.user;
          if (!user) throw new Error('Entre novamente como instrutor para publicar o curso.');
          const draft = read(DRAFTS_KEY, []).find(item => String(item.id) === publishButton.dataset.publishDraft);
          if (!draft) throw new Error('Não encontrei este curso na sua conta. Atualize o painel e tente novamente.');
          const status = publishButton.dataset.status === 'publicado' ? 'rascunho' : 'publicado';
          if (status === 'publicado') {
            const modules = Array.isArray(draft.modules) ? draft.modules : [];
            if (!modules.length || modules.some(module => !module.title || !module.content)) {
              window.alert('Antes de publicar, edite o curso e preencha o título e o conteúdo de cada módulo.');
              return;
            }
            if (!window.confirm('Publicar este curso no catálogo para que os alunos possam acessar?')) return;
          }
          const { error } = await supabase.from('instructor_drafts').update({ status }).eq('id', draft.id);
          if (error) throw error;
          await refreshInstructorDrafts(user);
          await loadPublishedCatalog();
          if (typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();
          window.alert(status === 'publicado' ? 'Curso publicado no catálogo do EducaIF.' : 'Curso retirado do catálogo e salvo como rascunho.');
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
        if (communityEnrollButton?.isConnected) communityEnrollButton.disabled = false;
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
        const modules = [...form.querySelectorAll('.module-editor-row')].map((row, index) => ({
          title: row.querySelector('[data-module-title]').value.trim(),
          content: row.querySelector('[data-module-content]').value.trim(),
          video_url: row.querySelector('[data-module-video]').value.trim(),
          position: index + 1
        }));
        if (modules.some(module => module.video_url && !getVideoEmbedUrl(module.video_url))) {
          throw new Error('Use um link válido de vídeo do YouTube ou Vimeo.');
        }
        if (!modules.length || modules.some(module => !module.title || !module.content)) throw new Error('Preencha o título e o conteúdo de todos os módulos.');
        const draftId = String(data.get('draftId') || '');
        const status = event.submitter?.id === 'publish-from-editor' ? 'publicado' : 'rascunho';
        const values = {
          title: String(data.get('title')).trim(),
          category: String(data.get('category')),
          audience: String(data.get('audience')).trim(),
          objective: String(data.get('objective')).trim(),
          description: String(data.get('description')).trim(),
          modules,
          status
        };
        const query = draftId && !draftId.startsWith('local-')
          ? supabase.from('instructor_drafts').update(values).eq('id', draftId)
          : supabase.from('instructor_drafts').insert({ ...values, instructor_id: user.id });
        const { data: savedDraft, error } = await query.select('id,title,category,audience,objective,description,modules,status,created_at').single();
        if (error) throw error;
        await refreshInstructorDrafts(user);
        form.reset();
        if (typeof window.renderInstructorDashboard === 'function') window.renderInstructorDashboard();
        await loadPublishedCatalog();
        window.alert(status === 'publicado' ? 'Curso publicado no catálogo do EducaIF.' : 'Rascunho salvo na sua conta EducaIF.');
      } catch (error) {
        console.error('Falha ao salvar rascunho do curso:', error);
        feedback(form, friendlyError(error), true);
        if (button) button.disabled = false;
      }
    })();
  }, true);
}

async function refreshInstructorDrafts(user) {
  const { data, error } = await supabase.from('instructor_drafts').select('id,title,category,audience,objective,description,modules,status,created_at').eq('instructor_id', user.id).order('created_at', { ascending: false });
  if (error) throw error;
  write(DRAFTS_KEY, data.map(draft => ({ ...draft, email: user.email, createdAt: draft.created_at })));
}

async function loadPublishedCatalog() {
  const { data, error } = await supabase.from('instructor_drafts').select('id,title,category,audience,objective,description,modules,status,created_at').eq('status', 'publicado').order('created_at', { ascending: false });
  if (error) {
    console.warn('Cursos publicados não foram carregados:', error.message);
    return;
  }
  window.setInstructorCourses?.(data);
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
}

function getVideoEmbedUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
      const id = host === 'youtu.be'
        ? url.pathname.split('/').filter(Boolean)[0]
        : url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts)\/([^/?]+)/)?.[1];
      return id && /^[\w-]{11}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
    }
    if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
      const id = url.pathname.split('/').filter(Boolean).find(part => /^\d+$/.test(part));
      return id ? `https://player.vimeo.com/video/${id}` : '';
    }
  } catch {}
  return '';
}

function renderPublishedModule(module, index) {
  const videoUrl = getVideoEmbedUrl(module.video_url);
  const video = videoUrl
    ? `<div class="module-video"><iframe src="${videoUrl}" title="Videoaula: ${escapeHtml(module.title)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`
    : '';
  return `<details class="module" ${index === 0 ? 'open' : ''}><summary><span>${index + 1}. ${escapeHtml(module.title)}</span><span>Aula</span></summary><div class="module-content">${escapeHtml(module.content).replace(/\n/g, '<br>')}${video}</div></details>`;
}

async function renderPublishedCourse() {
  const root = document.querySelector('#course-detail');
  const id = new URLSearchParams(location.search).get('id');
  if (!root || !/^[0-9a-f-]{36}$/i.test(id || '')) return;
  const { data: course, error } = await supabase.from('instructor_drafts')
    .select('id,title,category,audience,objective,description,modules,status,created_at')
    .eq('id', id).eq('status', 'publicado').maybeSingle();
  if (error || !course) {
    root.innerHTML = '<section class="section"><div class="container"><h1>Curso indisponível</h1><p>Este curso pode ter sido retirado do catálogo.</p><a class="button button-outline" href="catalogo.html">Voltar ao catálogo</a></div></section>';
    return;
  }
  const modules = Array.isArray(course.modules) ? course.modules : [];
  document.title = `${course.title} | EducaIF`;
  root.innerHTML = `<section class="course-intro"><div class="container course-intro-grid"><div class="course-intro-copy"><p class="breadcrumbs"><a href="index.html">Início</a> / <a href="catalogo.html">Cursos</a> / ${escapeHtml(course.category)}</p><p class="eyebrow">CURSO DA COMUNIDADE · ${escapeHtml(course.category).toUpperCase()}</p><h1>${escapeHtml(course.title)}</h1><p>${escapeHtml(course.description)}</p><div class="course-facts"><span>${modules.length} módulos</span><span>Online</span><span>Curso EducaIF</span></div></div><aside class="enroll-card"><div class="course-art technology"><span class="art-number">✳</span><span class="art-category">EDUCAIF</span></div><strong class="enroll-price">Gratuito</strong><p>Curso publicado por um instrutor da comunidade EducaIF.</p><a class="button button-outline button-full" href="catalogo.html">Explorar outros cursos</a></aside></div></section><section class="section"><div class="container course-body"><div><p class="eyebrow">SOBRE O CURSO</p><h2>O que você vai aprender</h2><div class="learning-points"><div class="learning-point">${escapeHtml(course.objective)}</div><div class="learning-point">Público: ${escapeHtml(course.audience)}</div></div><h2>Conteúdo do curso</h2><div class="module-list">${modules.map(renderPublishedModule).join('')}</div></div><aside class="course-sidebar"><h3>Quem ensina</h3><p class="instructor-bio">Curso desenvolvido por um instrutor da comunidade EducaIF.</p><a class="button button-outline button-full" href="sobre.html#contato">Falar com a equipe</a></aside></div></section>`;
}

function addCommunityEnrollmentAction() {
  const card = document.querySelector('#course-detail .enroll-card');
  const courseId = new URLSearchParams(location.search).get('id');
  if (!card || !/^[0-9a-f-]{36}$/i.test(courseId || '')) return;
  const catalogLink = card.querySelector('a[href="catalogo.html"]');
  const button = document.createElement('button');
  button.className = 'button button-dark button-full';
  button.id = 'community-enroll-button';
  button.dataset.courseId = courseId;
  button.textContent = 'Matricular-se gratuitamente';
  const dashboardLink = document.createElement('a');
  dashboardLink.className = 'button button-outline button-full';
  dashboardLink.id = 'community-enrollment-dashboard-link';
  dashboardLink.href = 'minha-area.html';
  dashboardLink.textContent = 'Abrir minha área de aluno';
  dashboardLink.hidden = true;
  card.insertBefore(button, catalogLink);
  card.insertBefore(dashboardLink, catalogLink);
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
    await loadPublishedCatalog();
    await renderPublishedCourse();
    addCommunityEnrollmentAction();
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (session?.user) {
      const user = await cacheUser(session.user);
      const pendingCommunity = sessionStorage.getItem(PENDING_COMMUNITY_ENROLLMENT_KEY);
      if (pendingCommunity && location.pathname.endsWith('/curso.html')) {
        sessionStorage.removeItem(PENDING_COMMUNITY_ENROLLMENT_KEY);
        if (user.role === 'aluno') await enrollCommunityCourse(pendingCommunity, document.querySelector('#community-enroll-button'));
        else window.alert('Entre com uma conta de aluno para se matricular neste curso.');
      }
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
