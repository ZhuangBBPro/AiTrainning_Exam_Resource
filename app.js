(function () {
  const bank = window.QUESTION_BANK;
  if (!bank || !bank.questions) {
    alert('题库数据加载失败，请确认 data/questions.js 存在。');
    return;
  }

  const rule = bank.meta.examRule;
  const state = {
    paper: [],
    answers: {},
    current: 0,
    mode: 'exam',
    trainingChecked: {},
    trainingFeedback: {},
  };

  const typeLabel = {
    judge: '是非题',
    single: '单选题',
    multiple: '多选题',
  };
  const modeLabel = {
    training: '训练模式',
    exam: '考试模式',
  };

  const els = {
    total: document.getElementById('total-count'),
    judge: document.getElementById('judge-count'),
    single: document.getElementById('single-count'),
    multiple: document.getElementById('multiple-count'),
    startBtn: document.getElementById('start-btn'),
    homeBtn: document.getElementById('home-btn'),
    submitBtn: document.getElementById('submit-btn'),
    restartBtn: document.getElementById('restart-btn'),
    prevBtn: document.getElementById('prev-btn'),
    nextBtn: document.getElementById('next-btn'),
    progressText: document.getElementById('progress-text'),
    modeText: document.getElementById('mode-text'),
    modeInputs: document.querySelectorAll('input[name="quiz-mode"]'),
    nav: document.getElementById('question-nav'),
    currentIndex: document.getElementById('current-index'),
    currentType: document.getElementById('current-type'),
    questionText: document.getElementById('question-text'),
    options: document.getElementById('options'),
    feedback: document.getElementById('next-feedback'),
    finalScore: document.getElementById('final-score'),
    finalSummary: document.getElementById('final-summary'),
    breakdown: document.getElementById('score-breakdown'),
    startView: document.getElementById('start-view'),
    quizView: document.getElementById('quiz-view'),
    resultView: document.getElementById('result-view'),
  };

  function setupMeta() {
    els.total.textContent = String(bank.meta.totalQuestions);
    els.judge.textContent = String(bank.meta.typeCounts.judge);
    els.single.textContent = String(bank.meta.typeCounts.single);
    els.multiple.textContent = String(bank.meta.typeCounts.multiple);
  }

  function pickRandom(items, count) {
    const clone = items.slice();
    for (let i = clone.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [clone[i], clone[j]] = [clone[j], clone[i]];
    }
    return clone.slice(0, count);
  }

  function normalizeExamQuestion(question) {
    if (question.type === 'judge') {
      return {
        ...question,
        options: [
          { key: 'T', text: '正确' },
          { key: 'F', text: '错误' },
        ],
      };
    }
    return question;
  }

  function createPaper() {
    const singlePart = pickRandom(bank.questions.single, rule.drawRatio.single);
    const judgePart = pickRandom(bank.questions.judge, rule.drawRatio.judge);
    const multiplePart = pickRandom(bank.questions.multiple, rule.drawRatio.multiple);

    // Keep section order as: single -> judge -> multiple.
    state.paper = [...singlePart, ...judgePart, ...multiplePart].map(normalizeExamQuestion);
    state.answers = {};
    state.current = 0;
    state.trainingChecked = {};
    state.trainingFeedback = {};
  }

  function showView(view) {
    const views = [els.startView, els.quizView, els.resultView];
    views.forEach((el) => el.classList.remove('active'));
    view.classList.add('active');
  }

  function getAnswer(questionId) {
    return state.answers[String(questionId)];
  }

  function hasAnswerValue(answer) {
    if (Array.isArray(answer)) return answer.length > 0;
    return typeof answer === 'string' && answer.length > 0;
  }

  function isCorrectAnswer(question, answer) {
    if (question.type === 'multiple') {
      const userSet = Array.isArray(answer) ? answer.join('') : '';
      const answerSet = Array.isArray(question.answer) ? question.answer.join('') : '';
      return userSet === answerSet;
    }
    return answer === question.answer;
  }

  function formatAnswerForFeedback(question) {
    if (question.type === 'judge') {
      return question.answer === 'T' ? 'T（正确）' : 'F（错误）';
    }
    if (question.type === 'multiple') {
      return Array.isArray(question.answer) ? question.answer.join('、') : String(question.answer || '');
    }
    return String(question.answer || '');
  }

  function getSelectedMode() {
    const selected = Array.from(els.modeInputs).find((item) => item.checked);
    return selected ? selected.value : 'exam';
  }

  function clearTrainingState(questionId) {
    const key = String(questionId);
    delete state.trainingChecked[key];
    delete state.trainingFeedback[key];
  }

  function setAnswer(question, value) {
    const key = String(question.id);
    if (!hasAnswerValue(value)) {
      delete state.answers[key];
    } else {
      state.answers[key] = value;
    }
    clearTrainingState(question.id);
  }

  function toggleMultiple(question, optionKey) {
    const key = String(question.id);
    const current = new Set(state.answers[key] || []);
    if (current.has(optionKey)) {
      current.delete(optionKey);
    } else {
      current.add(optionKey);
    }

    const ordered = question.options
      .map((item) => item.key)
      .filter((item) => current.has(item));

    if (ordered.length === 0) {
      delete state.answers[key];
    } else {
      state.answers[key] = ordered;
    }
    clearTrainingState(question.id);
  }

  function answeredCount() {
    return Object.values(state.answers).filter((value) => hasAnswerValue(value)).length;
  }

  function renderNav() {
    els.nav.innerHTML = '';
    state.paper.forEach((question, index) => {
      const btn = document.createElement('button');
      btn.className = 'nav-item';
      btn.textContent = String(index + 1);
      if (index === state.current) btn.classList.add('current');

      const qid = String(question.id);
      const value = getAnswer(question.id);
      if (hasAnswerValue(value)) {
        if (state.mode === 'training' && !state.trainingChecked[qid]) {
          btn.classList.add('pending');
        } else {
          btn.classList.add('answered');
        }
      }

      const feedback = state.trainingFeedback[qid];
      if (state.mode === 'training' && feedback && feedback.markWrong) {
        btn.classList.add('wrong');
      }

      btn.addEventListener('click', function () {
        state.current = index;
        renderQuiz();
      });

      els.nav.appendChild(btn);
    });
  }

  function renderOptions(question) {
    els.options.innerHTML = '';
    const answer = getAnswer(question.id);
    const feedback = state.trainingFeedback[String(question.id)];
    const isWrongInTraining = state.mode === 'training' && feedback && feedback.markWrong;

    question.options.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = 'option';
      btn.innerHTML = '<strong>' + item.key + '.</strong> ' + item.text;

      const selected = Array.isArray(answer) ? answer.includes(item.key) : answer === item.key;
      if (selected) btn.classList.add('selected');
      if (selected && isWrongInTraining) btn.classList.add('wrong-selected');

      btn.addEventListener('click', function () {
        if (question.type === 'multiple') {
          toggleMultiple(question, item.key);
        } else {
          const currentValue = getAnswer(question.id);
          if (currentValue === item.key) {
            setAnswer(question, '');
          } else {
            setAnswer(question, item.key);
          }
        }
        renderQuiz();
      });

      els.options.appendChild(btn);
    });
  }

  function renderTrainingFeedback(question) {
    if (state.mode !== 'training') {
      els.feedback.textContent = '';
      els.feedback.classList.remove('ok', 'err');
      els.feedback.classList.add('hidden');
      return;
    }

    const feedback = state.trainingFeedback[String(question.id)];
    if (!feedback || !feedback.message) {
      els.feedback.textContent = '';
      els.feedback.classList.remove('ok', 'err');
      els.feedback.classList.add('hidden');
      return;
    }

    els.feedback.textContent = feedback.message;
    els.feedback.classList.remove('hidden');
    els.feedback.classList.toggle('ok', feedback.correct);
    els.feedback.classList.toggle('err', !feedback.correct);
  }

  function renderQuiz() {
    const q = state.paper[state.current];
    els.currentIndex.textContent = '第 ' + (state.current + 1) + ' 题 / 共 100 题';
    els.currentType.textContent = typeLabel[q.type] || q.typeLabel;
    els.questionText.textContent = q.question;
    els.progressText.textContent = '已答 ' + answeredCount() + ' / 100';
    els.modeText.textContent = '当前模式：' + modeLabel[state.mode];
    els.submitBtn.textContent = state.mode === 'training' ? '重新开始' : '提交试卷';

    renderOptions(q);
    renderNav();
    renderTrainingFeedback(q);

    els.prevBtn.disabled = state.current === 0;
    els.nextBtn.disabled = state.mode === 'exam' && state.current === state.paper.length - 1;
  }

  function scorePaper() {
    const typeStats = {
      single: { total: 0, correct: 0 },
      judge: { total: 0, correct: 0 },
      multiple: { total: 0, correct: 0 },
    };

    let score = 0;
    state.paper.forEach((q) => {
      typeStats[q.type].total += 1;
      const user = getAnswer(q.id);
      const correct = isCorrectAnswer(q, user);

      if (correct) {
        typeStats[q.type].correct += 1;
        score += rule.scorePerQuestion[q.type];
      }
    });

    return { score, typeStats };
  }

  function renderResult() {
    const result = scorePaper();
    const answered = answeredCount();
    const notAnswered = state.paper.length - answered;

    els.finalScore.textContent = result.score + ' 分';
    els.finalSummary.textContent =
      '本次共答对 ' +
      (result.typeStats.single.correct + result.typeStats.judge.correct + result.typeStats.multiple.correct) +
      ' 题，未作答 ' +
      notAnswered +
      ' 题。';

    const rows = [
      { key: 'single', label: '单选题' },
      { key: 'judge', label: '是非题' },
      { key: 'multiple', label: '多选题' },
    ];

    els.breakdown.innerHTML = '';
    rows.forEach((row) => {
      const stat = result.typeStats[row.key];
      const points = stat.correct * rule.scorePerQuestion[row.key];
      const div = document.createElement('div');
      div.className = 'breakdown-item';
      div.innerHTML =
        '<div><h3>' +
        row.label +
        '</h3><p>答对 ' +
        stat.correct +
        ' / ' +
        stat.total +
        ' 题</p></div><strong>' +
        points +
        ' 分</strong>';
      els.breakdown.appendChild(div);
    });
  }

  function startExam() {
    state.mode = getSelectedMode();
    createPaper();
    renderQuiz();
    showView(els.quizView);
  }

  function submitExam() {
    if (state.mode === 'training') {
      createPaper();
      renderQuiz();
      return;
    }

    const unAnswered = state.paper.length - answeredCount();
    const ok = window.confirm(
      unAnswered > 0
        ? '还有 ' + unAnswered + ' 题未作答，确认现在交卷？'
        : '确认提交试卷并查看成绩？'
    );

    if (!ok) return;
    renderResult();
    showView(els.resultView);
  }

  function bindEvents() {
    els.startBtn.addEventListener('click', startExam);
    els.homeBtn.addEventListener('click', function () {
      showView(els.startView);
    });
    els.submitBtn.addEventListener('click', submitExam);
    els.restartBtn.addEventListener('click', function () {
      showView(els.startView);
    });

    els.prevBtn.addEventListener('click', function () {
      if (state.current > 0) {
        state.current -= 1;
        renderQuiz();
      }
    });

    els.nextBtn.addEventListener('click', function () {
      if (state.mode === 'training') {
        const question = state.paper[state.current];
        const qid = String(question.id);
        const answer = getAnswer(question.id);

        if (!hasAnswerValue(answer)) {
          state.trainingFeedback[qid] = {
            correct: false,
            message: '请先作答后再进入下一题',
            markWrong: false,
          };
          renderQuiz();
          return;
        }

        if (!state.trainingChecked[qid]) {
          const correct = isCorrectAnswer(question, answer);
          state.trainingChecked[qid] = true;
          state.trainingFeedback[qid] = {
            correct,
            message: correct
              ? '回答正确'
              : '回答错误，正确答案：' + formatAnswerForFeedback(question),
            markWrong: !correct,
          };
          renderQuiz();
          return;
        }
      }

      if (state.current < state.paper.length - 1) {
        state.current += 1;
        renderQuiz();
      }
    });
  }

  setupMeta();
  bindEvents();
})();
