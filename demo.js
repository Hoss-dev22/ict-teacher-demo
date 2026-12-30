/* ==========================================================================
   ICT Teacher — PUBLIC DEMO SHIM (fake seed data only, no backend)
   --------------------------------------------------------------------------
   This file is NOT loaded by the production app. It is injected only in the
   public demo deployment (see DEMO.md). It intercepts every /api/ fetch and
   answers from an in-memory/localStorage seed database with invented
   students, classes and grades. No real record is ever touched: there is no
   network backend in demo mode at all.
   Activate by setting window.ICT_DEMO = true before this script loads.
   ========================================================================== */
(function () {
  "use strict";
  if (!window.ICT_DEMO) return;

  var DB_KEY = "ict_demo_db_v1";
  var TOKEN = "ict-demo-token";
  var DEFAULT_THRESHOLDS = {
    excellent_min: 85, very_good_min: 75, good_min: 65,
    average_min: 55, below_average_min: 45, poor_min: 35,
  };
  var BANDS = [
    ["excellent_min", "Excellent", "score-excellent"],
    ["very_good_min", "Very Good", "score-very-good"],
    ["good_min", "Good", "score-good"],
    ["average_min", "Average", "score-average"],
    ["below_average_min", "Below Average", "score-below-average"],
    ["poor_min", "Poor", "score-poor"],
  ];

  /* ---------------- seed data (all invented) ---------------- */
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }
  function daysAgoDate(d) {
    var dt = new Date(); dt.setDate(dt.getDate() - d);
    return dt.toISOString().split("T")[0];
  }
  function seedDb() {
    var classes = [
      { id: "c1", name: "Grade 5 - A", academic_year: "2025/2026", passing_mark: 50, is_archived: false, created_at: "2025-09-01T08:00:00Z" },
      { id: "c2", name: "Grade 5 - B", academic_year: "2025/2026", passing_mark: 50, is_archived: false, created_at: "2025-09-01T08:00:00Z" },
      { id: "c3", name: "Grade 6 - A", academic_year: "2025/2026", passing_mark: 50, is_archived: false, created_at: "2025-09-01T08:00:00Z" },
    ];
    var names = {
      c1: ["Ahmed Samy Nasser", "Mariam Khaled Adel", "Youssef Omar Fathy", "Sara Mahmoud Ali", "Omar Hassan Ibrahim", "Nour Adel Samir", "Farida Tarek Nabil", "Karim Basem Fouad"],
      c2: ["Laila Sherif Mahmoud", "Hassan Ali Mohamed", "Salma Wael Gamal", "Adam Tamer Hosny", "Jana Khalil Adel", "Zyad Mohamed Saad", "Rodina Ahmed Fathi", "Seif El-Din Amr"],
      c3: ["Malak Sherif Adel", "Yassin Mohamed Ali", "Aisha Basem Fouad", "Hamza Tarek Samy", "Joudy Khaled Adel", "Bilal Omar Fathy", "Talia Adel Samir", "Jenan Wael Gamal"],
    };
    var students = [];
    classes.forEach(function (c) {
      names[c.id].forEach(function (n, i) {
        students.push({
          id: c.id + "-s" + (i + 1), name: n, student_id: "STU-" + c.id.slice(1) + "-" + String(i + 1).padStart(2, "0"),
          class_id: c.id, is_active: true, is_archived: false, created_at: "2025-09-02T08:00:00Z",
        });
      });
    });
    var specs = [
      ["Quiz 1", "Test", 55, 20, 10, 1],
      ["Assignment 1", "Assignment", 41, 10, 5, 0.5],
      ["Midterm Exam", "Test", 28, 50, 25, 2],
      ["Practical Exam", "Practical", 14, 30, 15, 1.5],
      ["Final Exam", "Test", 3, 100, 50, 2],
    ];
    var assessments = [], results = [];
    classes.forEach(function (c) {
      specs.forEach(function (sp, ai) {
        var aid = c.id + "-a" + (ai + 1);
        assessments.push({
          id: aid, class_id: c.id, name: sp[0], assessment_type: sp[1], date: daysAgoDate(sp[2]),
          max_mark: sp[3], passing_mark: sp[4], weight: sp[5], is_published: true,
          created_at: daysAgoDate(sp[2]) + "T08:00:00Z", updated_at: daysAgoDate(sp[2]) + "T08:00:00Z",
        });
        students.filter(function (s) { return s.class_id === c.id; }).forEach(function (s, si) {
          // A few deliberate absences / missing rows so the demo shows all states.
          if (ai === 4 && si === 2) { results.push({ id: aid + "-" + s.id, assessment_id: aid, student_id: s.id, score: null, status: "absent", percentage: null }); return; }
          if (ai === 4 && si === 7 && c.id === "c1") return; // missing result
          if (ai === 2 && si === 5 && c.id === "c2") return; // missing result
          var base = 52 + ((si * 37 + ai * 13 + c.id.charCodeAt(1) * 7) % 46); // 52..97 spread
          var jitter = Math.round((hashStr(s.name + sp[0]) - 0.5) * 22);
          var pct = Math.max(28, Math.min(99, base + jitter));
          if (si === 3 && ai >= 3) pct = Math.max(30, pct - 24); // one declining+failing arc
          var score = Math.round((pct / 100) * sp[3] * 10) / 10;
          results.push({
            id: aid + "-" + s.id, assessment_id: aid, student_id: s.id,
            score: score, status: "present", percentage: Math.round((score / sp[3]) * 10000) / 100,
          });
        });
      });
    });
    return {
      seq: 100,
      profile: { school_name: "El Noor School (Demo)", teacher_name: "Demo Teacher", subject_name: "ICT", academic_year: "2025/2026", passing_mark: 50, is_setup_complete: true },
      thresholds: Object.assign({}, DEFAULT_THRESHOLDS),
      classes: classes, students: students, assessments: assessments, results: results, support: [],
    };
  }
  function loadDb() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall through to seed */ }
    var db = seedDb();
    saveDb(db);
    return db;
  }
  function saveDb(db) {
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { /* private mode */ }
  }
  var db = loadDb();
  function uid(p) { db.seq += 1; return p + db.seq; }
  function nowIso() { return new Date().toISOString(); }

  /* ---------------- analytics (mirrors backend compute(), current-roster) ---------------- */
  function num(v, d) { var n = Number(v); return Number.isFinite(n) ? n : (d || 0); }
  function round2(n) { return n == null ? null : Math.round(n * 100) / 100; }
  function passRate(p, t) { return t > 0 ? round2((p / t) * 100) : null; }
  function band(pct, th) {
    if (pct == null) return { label: "Not scored", class: "none" };
    for (var i = 0; i < BANDS.length; i++) {
      if (pct >= num(th[BANDS[i][0]], DEFAULT_THRESHOLDS[BANDS[i][0]])) return { label: BANDS[i][1], class: BANDS[i][2] };
    }
    return { label: "Very Poor", class: "score-very-poor" };
  }
  function ranksOf(map) { // {id: value} -> competition ranks
    var sorted = Object.keys(map).map(function (k) { return [k, map[k]]; }).sort(function (a, b) { return b[1] - a[1] || (a[0] < b[0] ? -1 : 1); });
    var out = {}, prev = null, rank = 0;
    sorted.forEach(function (kv, i) { if (kv[1] !== prev) { rank = i + 1; prev = kv[1]; } out[kv[0]] = rank; });
    return out;
  }
  function computeSummary() {
    var th = db.thresholds;
    var classById = {}, studentById = {}, assessmentById = {};
    db.classes.forEach(function (c) { classById[c.id] = c; });
    db.students.forEach(function (s) { studentById[s.id] = s; });
    var published = db.assessments.filter(function (a) { return a.is_published; })
      .sort(function (a, b) { return (a.date < b.date ? 1 : -1); });
    published.forEach(function (a) { assessmentById[a.id] = a; });
    var activeClassIds = {};
    db.classes.forEach(function (c) { if (!c.is_archived) activeClassIds[c.id] = true; });
    var activeStudentIds = {};
    db.students.forEach(function (s) {
      if (s.is_active && !s.is_archived && activeClassIds[s.class_id]) activeStudentIds[s.id] = true;
    });
    var resByA = {}, resByS = {};
    db.results.forEach(function (r) {
      (resByA[r.assessment_id] = resByA[r.assessment_id] || []).push(r);
      (resByS[r.student_id] = resByS[r.student_id] || []).push(r);
    });
    function pctOf(r) {
      var a = assessmentById[r.assessment_id]; if (!a || r.status === "absent" || r.score == null) return null;
      return round2((num(r.score) / num(a.max_mark)) * 100);
    }
    // assessment stats
    var aStats = {};
    published.forEach(function (a) {
      var rows = (resByA[a.id] || []).filter(function (r) { return r.status === "present" && pctOf(r) != null; });
      var pcts = {}; rows.forEach(function (r) { pcts[r.student_id] = pctOf(r); });
      var rk = ranksOf(pcts);
      var thr = num(a.passing_mark, 0);
      var passes = rows.filter(function (r) { return pcts[r.student_id] >= thr; }).length;
      var roster = db.students.filter(function (s) { return s.class_id === a.class_id && !s.is_archived; });
      var recorded = {};
      (resByA[a.id] || []).forEach(function (r) { if (r.status === "present" || r.status === "absent") recorded[r.student_id] = true; });
      var avg = rows.length ? round2(rows.reduce(function (t, r) { return t + pcts[r.student_id]; }, 0) / rows.length) : null;
      aStats[a.id] = {
        id: a.id, name: a.name, class_id: a.class_id, class_name: (classById[a.class_id] || {}).name || null,
        date: a.date, type: a.assessment_type, max_mark: a.max_mark, passing_mark: thr, weight: num(a.weight, 1),
        expected: roster.length, present: rows.length,
        absent: (resByA[a.id] || []).filter(function (r) { return r.status === "absent"; }).length,
        missing: roster.filter(function (s) { return !recorded[s.id]; }).length,
        average: avg, pass_rate: passRate(passes, rows.length), passing: passes,
        results: rows.map(function (r) {
          return {
            student_id: r.student_id, student_name: (studentById[r.student_id] || {}).name || "Unknown",
            score: r.score, percentage: pcts[r.student_id], rank: rk[r.student_id] || null, band: band(pcts[r.student_id], th),
          };
        }).sort(function (x, y) { return (x.rank || 999) - (y.rank || 999); }),
      };
    });
    // student metrics
    var metrics = {}, exactByStudent = {};
    db.students.forEach(function (s) {
      var sid = s.id;
      var myResults = (resByS[sid] || []).slice().sort(function (a, b2) {
        var da = (assessmentById[a.assessment_id] || {}).date || "", db2 = (assessmentById[b2.assessment_id] || {}).date || "";
        return da < db2 ? -1 : 1;
      });
      var history = [], wSum = 0, wTotal = 0;
      myResults.forEach(function (r) {
        var a = assessmentById[r.assessment_id]; var p = pctOf(r);
        if (!a || p == null) return;
        var w = num(a.weight, 1);
        history.push({
          assessment_id: a.id, assessment: a.name, date: a.date, score: r.score, percentage: p,
          passing_mark: num(a.passing_mark, 0), weight: w, band: band(p, th), passed: p >= num(a.passing_mark, 0),
        });
        wSum += p * w; wTotal += w;
      });
      var exact = wTotal > 0 ? wSum / wTotal : null;
      exactByStudent[sid] = exact;
      var avg = exact == null ? null : round2(exact);
      var failed = history.filter(function (h) { return !h.passed; });
      var classMark = num((classById[s.class_id] || {}).passing_mark, 50);
      var missing = [], assessmentHistory = [];
      published.forEach(function (a) {
        if (a.class_id !== s.class_id) return;
        var r = (resByS[sid] || []).find(function (x) { return x.assessment_id === a.id; });
        if (!r) missing.push({ id: a.id, name: a.name, date: a.date });
        var status = r && (r.status === "present" || r.status === "absent") ? r.status : "missing";
        var p = r ? pctOf(r) : null;
        assessmentHistory.push({
          assessment_id: a.id, assessment: a.name, date: a.date, status: status,
          status_label: status === "missing" ? "Missing Result" : status.charAt(0).toUpperCase() + status.slice(1),
          score: r ? r.score : null, percentage: p, passed: status === "present" && p != null && p >= num(a.passing_mark, 0),
        });
      });
      var trend = "insufficient data";
      if (history.length >= 2) {
        var delta = history[history.length - 1].percentage - history[history.length - 2].percentage;
        trend = delta <= -10 ? "declining" : delta >= 10 ? "improving" : "steady";
      }
      var reasons = [], kind = null;
      if (failed.length) { reasons.push("Failed " + failed.length + " published assessment(s)"); kind = "academic"; }
      if (exact != null && exact < classMark) { reasons.push("Average " + avg + "% is below the class mark of " + classMark + "%"); kind = "academic"; }
      if (failed.length >= 2) reasons.push("Repeated poor performance");
      if (trend === "declining") { reasons.push("Declining score trend"); kind = "academic"; }
      if (missing.length) {
        reasons.push("Missing result for " + missing[0].name + (missing.length > 1 ? " (+" + (missing.length - 1) + " more)" : ""));
        if (!kind) kind = "missing";
      }
      var action = "No action needed";
      if (failed.length) action = "Arrange individual support and extra practice";
      else if (trend === "declining") action = "Schedule a revision session and follow-up assessment";
      else if (kind === "academic") action = "Monitor closely and give targeted revision";
      else if (kind === "missing") action = "Record the missing result or mark the student absent";
      metrics[sid] = {
        id: sid, name: s.name, student_id: s.student_id || null, class_id: s.class_id,
        class_name: (classById[s.class_id] || {}).name || null,
        is_active: !!s.is_active, is_archived: !!s.is_archived, class_passing_mark: classMark,
        count: history.length, average: avg, latest: history.length ? history[history.length - 1] : null,
        history: history, trend: trend,
        strengths: history.filter(function (h) { return h.percentage >= num(th.excellent_min, 85); }).slice(-3).map(function (h) { return h.assessment; }),
        weaknesses: failed.slice(-3).map(function (h) { return h.assessment; }),
        failed: failed.length, missing: missing, missing_count: missing.length,
        assessment_history: assessmentHistory, reasons: reasons, risk_kind: kind, suggested_action: action,
        support_actions: db.support.filter(function (x) { return x.student_id === sid; }),
        latest_rank: null, rank: null, class_rank: null,
      };
    });
    var rankable = {};
    Object.keys(metrics).forEach(function (sid) {
      if (exactByStudent[sid] != null && metrics[sid].is_active && !metrics[sid].is_archived) rankable[sid] = exactByStudent[sid];
    });
    var overallRanks = ranksOf(rankable);
    Object.keys(metrics).forEach(function (sid) { metrics[sid].rank = overallRanks[sid] || null; });
    var byClass = {};
    Object.keys(rankable).forEach(function (sid) {
      var cid = metrics[sid].class_id;
      (byClass[cid] = byClass[cid] || {})[sid] = rankable[sid];
    });
    Object.keys(byClass).forEach(function (cid) {
      var rk = ranksOf(byClass[cid]);
      Object.keys(rk).forEach(function (sid) { metrics[sid].class_rank = rk[sid]; });
    });
    // class metrics
    var classMetrics = db.classes.map(function (c) {
      var members = Object.keys(metrics).map(function (k) { return metrics[k]; })
        .filter(function (m) { return m.class_id === c.id && m.is_active && !m.is_archived; });
      var scored = members.filter(function (m) { return exactByStudent[m.id] != null; });
      var avgs = scored.map(function (m) { return exactByStudent[m.id]; });
      var mark = num(c.passing_mark, 50);
      var passing = avgs.filter(function (v) { return v >= mark; }).length;
      var cAssessments = published.filter(function (a) { return a.class_id === c.id; });
      var aAvgs = cAssessments.map(function (a) { return aStats[a.id] && aStats[a.id].average; }).filter(function (v) { return v != null; });
      var declining = (aAvgs.length >= 2 && aAvgs[0] < aAvgs[1] - 10) || members.filter(function (m) { return m.trend === "declining"; }).length >= 2;
      var status = !avgs.length ? "No data" : declining ? "Declining" : (passing / scored.length >= 0.8 ? "On track" : passing / scored.length >= 0.5 ? "Needs attention" : "At risk");
      var ranking = scored.map(function (m) { return { student_id: m.id, name: m.name, average: m.average, rank: m.class_rank }; })
        .sort(function (a, b) { return (a.rank || 999) - (b.rank || 999) || (a.name < b.name ? -1 : 1); });
      return {
        id: c.id, name: c.name, academic_year: c.academic_year, passing_mark: mark, is_archived: !!c.is_archived,
        student_count: members.length,
        class_average: avgs.length ? round2(avgs.reduce(function (t, v) { return t + v; }, 0) / avgs.length) : null,
        overall_pass_rate: passRate(passing, scored.length),
        latest_assessment: cAssessments.length ? { id: cAssessments[0].id, name: cAssessments[0].name, date: cAssessments[0].date } : null,
        assessment_count: cAssessments.length,
        missing_results: members.reduce(function (t, m) { return t + m.missing_count; }, 0),
        performance_status: status, declining: declining, ranking: ranking,
      };
    });
    // global rates + attention + recent
    var liveA = {};
    published.forEach(function (a) { if (activeClassIds[a.class_id]) liveA[a.id] = true; });
    var allValid = db.results.filter(function (r) {
      return r.status === "present" && pctOf(r) != null && liveA[r.assessment_id] && activeStudentIds[r.student_id];
    });
    var passedResults = allValid.filter(function (r) {
      return pctOf(r) >= num((assessmentById[r.assessment_id] || {}).passing_mark, 0);
    }).length;
    var allScored = Object.keys(metrics).map(function (k) { return metrics[k]; })
      .filter(function (m) { return exactByStudent[m.id] != null && activeStudentIds[m.id]; });
    var attention = Object.keys(metrics).map(function (k) { return metrics[k]; })
      .filter(function (m) { return m.risk_kind && activeStudentIds[m.id] && activeClassIds[m.class_id]; })
      .map(function (m) {
        return {
          student_id: m.id, name: m.name, class: m.class_name, average: m.average, rank: m.rank,
          class_rank: m.class_rank, reason: m.reasons.join("; "), suggested_action: m.suggested_action, kind: m.risk_kind,
        };
      })
      .sort(function (a, b) {
        if ((a.kind !== "academic") !== (b.kind !== "academic")) return a.kind !== "academic" ? 1 : -1;
        return (a.average == null ? 999 : a.average) - (b.average == null ? 999 : b.average);
      });
    var recent = published.filter(function (a) { return activeClassIds[a.class_id]; }).slice(0, 5).map(function (a) {
      var st = aStats[a.id];
      return {
        id: a.id, name: a.name, type: a.assessment_type, date: a.date, class: st.class_name, max_mark: a.max_mark,
        expected: st.expected, attended: st.present, absent: st.absent, missing: st.missing,
        average: st.average, pass_rate: st.pass_rate, passing_mark: st.passing_mark,
      };
    });
    return {
      profile: db.profile, thresholds: th,
      totals: {
        students: Object.keys(activeStudentIds).length,
        classes: Object.keys(activeClassIds).length,
        published_assessments: Object.keys(liveA).length,
      },
      overall_pass_rate: passRate(passedResults, allValid.length),
      overall_class_pass_rate: passRate(
        allScored.filter(function (m) { return exactByStudent[m.id] >= m.class_passing_mark; }).length, allScored.length),
      students_at_risk: attention.filter(function (a) { return a.kind === "academic"; }).length,
      students_missing_results: Object.keys(metrics).map(function (k) { return metrics[k]; })
        .filter(function (m) { return m.missing_count && m.is_active && !m.is_archived && activeClassIds[m.class_id]; }).length,
      attention: attention,
      classes: classMetrics,
      students: Object.keys(metrics).map(function (k) { return metrics[k]; }),
      assessments: published.map(function (a) { return aStats[a.id]; }),
      all_assessments: db.assessments.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(function (a) {
        return {
          id: a.id, name: a.name, class_id: a.class_id, date: a.date, type: a.assessment_type,
          is_published: !!a.is_published, passing_mark: a.passing_mark, max_mark: a.max_mark, weight: num(a.weight, 1),
        };
      }),
      class_alerts: classMetrics.filter(function (c) { return !c.is_archived && (c.declining || c.performance_status === "At risk" || c.performance_status === "Declining"); }),
      recent_assessments: recent,
    };
  }

  /* ---------------- serializers ---------------- */
  function classOut(c) {
    return {
      id: c.id, name: c.name, academic_year: c.academic_year || db.profile.academic_year,
      passing_mark: Math.round(num(c.passing_mark, 50)),
      student_count: db.students.filter(function (s) { return s.class_id === c.id && s.is_active && !s.is_archived; }).length,
      is_archived: !!c.is_archived, created_at: c.created_at || nowIso(),
    };
  }
  function studentOut(s) {
    var c = db.classes.find(function (x) { return x.id === s.class_id; });
    return {
      id: s.id, name: s.name, student_id: s.student_id || null, class_id: s.class_id,
      class_name: c ? c.name : null, is_active: !!s.is_active, is_archived: !!s.is_archived,
      created_at: s.created_at || nowIso(),
    };
  }
  function assessmentOut(a) {
    var c = db.classes.find(function (x) { return x.id === a.class_id; });
    return {
      id: a.id, class_id: a.class_id, class_name: c ? c.name : null, name: a.name,
      assessment_type: a.assessment_type, date: a.date, max_mark: a.max_mark,
      passing_mark: Math.round(num(a.passing_mark, (c || {}).passing_mark || 50)),
      weight: num(a.weight, 1), is_published: !!a.is_published,
      created_at: a.created_at || nowIso(), updated_at: a.updated_at || nowIso(),
    };
  }

  /* ---------------- route handler ---------------- */
  function json(status, data) {
    return new Response(JSON.stringify(data), { status: status, headers: { "Content-Type": "application/json" } });
  }
  function noContent() { return new Response(null, { status: 204 }); }
  function parseBody(init) {
    if (!init || typeof init.body !== "string") return {};
    try { return JSON.parse(init.body); } catch (e) { return {}; }
  }
  function handle(method, route, query, init) {
    var body = parseBody(init);
    var parts = route.split("/").filter(Boolean);
    var seg = function (i) { return parts[i]; };

    if (route === "setup/status") return json(200, { is_setup_complete: true });
    if (route === "login" && method === "POST") {
      if (body.username === "demo" && body.password === "demo123") {
        return json(200, { access_token: TOKEN, token_type: "bearer", user: { username: "demo", role: "teacher" } });
      }
      return json(401, { detail: "Invalid demo credentials — use demo / demo123" });
    }
    var auth = (init && init.headers && init.headers.Authorization) || "";
    if (auth.indexOf(TOKEN) === -1 && route !== "me") {
      // Be permissive once logged in shape exists; only /me enforces strictly
      // (initAuth drops the token on a failed /me, matching production).
      if (route === "me") return json(401, { detail: "Unauthenticated" });
    }
    if (route === "me" && method === "GET") {
      if (auth.indexOf(TOKEN) === -1) return json(401, { detail: "Unauthenticated" });
      return json(200, { id: "u-demo", username: "demo", role: "teacher" });
    }
    if (route === "logout" && method === "POST") return json(200, {});

    if (seg(0) === "classes") {
      if (method === "GET" && parts.length === 1) {
        var arch = query.get("archived") === "true";
        var search = (query.get("search") || "").toLowerCase();
        return json(200, db.classes.filter(function (c) {
          return !!c.is_archived === arch && (!search || c.name.toLowerCase().indexOf(search) !== -1);
        }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(classOut));
      }
      if (method === "POST" && parts.length === 1) {
        var nc = { id: uid("c"), name: String(body.name || "New Class").trim(), academic_year: db.profile.academic_year, passing_mark: num(body.passing_mark, 50), is_archived: false, created_at: nowIso() };
        db.classes.push(nc); saveDb(db);
        return json(201, classOut(nc));
      }
      var cid = seg(1);
      var cls = db.classes.find(function (x) { return x.id === cid; });
      if (!cls) return json(404, { detail: "Class not found" });
      if (method === "PUT") {
        cls.name = String(body.name || cls.name).trim();
        if (body.passing_mark != null) cls.passing_mark = num(body.passing_mark, 50);
        saveDb(db); return json(200, classOut(cls));
      }
      if (method === "DELETE") { cls.is_archived = true; saveDb(db); return json(200, classOut(cls)); }
      if (method === "POST" && seg(2) === "restore") { cls.is_archived = false; saveDb(db); return json(200, classOut(cls)); }
      if (method === "GET" && seg(2) === "students") {
        return json(200, db.students.filter(function (s) { return s.class_id === cid; })
          .sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(studentOut));
      }
      if (method === "GET" && seg(2) === "history") {
        var sum = computeSummary();
        var cm = sum.classes.find(function (x) { return x.id === cid; });
        return json(200, { class: cm || classOut(cls), assessments: sum.assessments.filter(function (a) { return a.class_id === cid; }) });
      }
    }

    if (seg(0) === "students") {
      if (method === "GET" && parts.length === 1) {
        var qClass = query.get("class_id"), qSearch = (query.get("search") || "").toLowerCase();
        var qArch = query.get("archived");
        return json(200, db.students.filter(function (s) {
          if (qClass && s.class_id !== qClass) return false;
          if (qSearch && s.name.toLowerCase().indexOf(qSearch) === -1) return false;
          if (qArch === "true" && !s.is_archived) return false;
          if (qArch === "false" && s.is_archived) return false;
          return true;
        }).sort(function (a, b) { return a.name < b.name ? -1 : 1; }).map(studentOut));
      }
      if (method === "POST" && parts.length === 1) {
        var ns = {
          id: uid("s"), name: String(body.name || "").trim(), student_id: body.student_id || null,
          class_id: body.class_id, is_active: true, is_archived: false, created_at: nowIso(),
        };
        if (!ns.name || !db.classes.some(function (c) { return c.id === ns.class_id; })) {
          return json(422, { detail: "Name and a valid class are required" });
        }
        db.students.push(ns); saveDb(db);
        return json(201, studentOut(ns));
      }
      if (method === "POST" && seg(1) === "move") {
        var mv = db.students.find(function (s) { return s.id === body.student_id; });
        if (!mv) return json(404, { detail: "Student not found" });
        mv.class_id = body.target_class_id; saveDb(db);
        return json(200, studentOut(mv));
      }
      if (method === "POST" && seg(1) === "import") {
        return json(200, { imported: 0, skipped: 0, errors: ["Demo mode: Excel import is disabled — add students manually."] });
      }
      var sid = seg(1);
      var stu = db.students.find(function (x) { return x.id === sid; });
      if (!stu) return json(404, { detail: "Student not found" });
      if (method === "PUT") {
        stu.name = String(body.name || stu.name).trim();
        stu.student_id = body.student_id || null;
        if (body.class_id) stu.class_id = body.class_id;
        saveDb(db); return json(200, studentOut(stu));
      }
      if (method === "DELETE") { stu.is_archived = true; saveDb(db); return noContent(); }
      if (method === "POST" && seg(2) === "restore") { stu.is_archived = false; saveDb(db); return json(200, studentOut(stu)); }
    }

    if (seg(0) === "assessments") {
      if (method === "GET" && parts.length === 1) {
        var incDrafts = query.get("include_drafts") === "true";
        var aClass = query.get("class_id");
        return json(200, db.assessments.filter(function (a) {
          return (incDrafts || a.is_published) && (!aClass || a.class_id === aClass);
        }).sort(function (a, b) { return a.date < b.date ? 1 : -1; }).map(assessmentOut));
      }
      if (method === "POST" && parts.length === 1) return upsertAssessment(body, null);
      var aid = decodeURIComponent(seg(1) || "");
      var asmt = db.assessments.find(function (x) { return x.id === aid; });
      if (seg(2) === "results" && seg(3)) {
        var rid = decodeURIComponent(seg(3));
        db.results = db.results.filter(function (r) { return !(r.assessment_id === aid && r.id === rid); });
        saveDb(db); return noContent();
      }
      if (!asmt) return json(404, { detail: "Assessment not found" });
      if (method === "GET") {
        var roster = db.students.filter(function (s) { return s.class_id === asmt.class_id; })
          .sort(function (a, b) { return a.name < b.name ? -1 : 1; });
        var rows = roster.map(function (s) {
          var r = db.results.find(function (x) { return x.assessment_id === aid && x.student_id === s.id; });
          var status = r && (r.status === "present" || r.status === "absent") ? r.status : "missing";
          return {
            id: s.id, name: s.name, is_active: !!s.is_active, is_archived: !!s.is_archived,
            is_currently_enrolled: s.class_id === asmt.class_id,
            result_id: r ? r.id : null, score: r ? r.score : null, status: status,
            status_label: status === "missing" ? "Missing Result" : status.charAt(0).toUpperCase() + status.slice(1),
            percentage: r && r.status === "present" && r.score != null ? round2((num(r.score) / num(asmt.max_mark)) * 100) : null,
          };
        });
        return json(200, { assessment: assessmentOut(asmt), students: rows });
      }
      if (method === "PUT") return upsertAssessment(body, asmt);
      if (method === "DELETE") {
        if (db.results.some(function (r) { return r.assessment_id === aid; })) {
          return json(400, { detail: "Cannot delete an assessment that has results" });
        }
        db.assessments = db.assessments.filter(function (x) { return x.id !== aid; });
        saveDb(db); return noContent();
      }
    }

    if (route === "analytics/summary" && method === "GET") return json(200, computeSummary());
    if (seg(0) === "analytics" && seg(1) === "students" && seg(2)) {
      var sum = computeSummary();
      var metric = sum.students.find(function (s) { return s.id === decodeURIComponent(seg(2)); });
      if (!metric) return json(404, { detail: "Student not found" });
      return json(200, {
        student: metric, thresholds: sum.thresholds,
        rankings: { overall: sum.students.filter(function (s) { return s.rank; }).sort(function (a, b) { return a.rank - b.rank; }).map(function (s) { return { id: s.id, name: s.name, average: s.average, rank: s.rank }; }) },
      });
    }
    if (seg(0) === "analytics" && seg(1) === "classes" && seg(2)) {
      var sum2 = computeSummary();
      var cm2 = sum2.classes.find(function (c) { return c.id === seg(2); });
      if (!cm2) return json(404, { detail: "Class not found" });
      return json(200, { class: cm2, assessments: sum2.assessments.filter(function (a) { return a.class_id === seg(2); }) });
    }
    if (route === "score-settings" && method === "GET") return json(200, db.thresholds);
    if (route === "score-settings" && method === "PUT") {
      Object.keys(DEFAULT_THRESHOLDS).forEach(function (k) { if (body[k] != null) db.thresholds[k] = num(body[k]); });
      saveDb(db); return json(200, db.thresholds);
    }
    if (route === "setup/profile" && method === "GET") return json(200, Object.assign({ is_setup_complete: true }, db.profile));
    if (route === "setup/profile" && method === "PUT") {
      ["subject_name", "school_name", "teacher_name", "academic_year"].forEach(function (k) {
        if (body[k]) db.profile[k] = body[k];
      });
      if (body.passing_mark != null) db.profile.passing_mark = num(body.passing_mark, 50);
      saveDb(db); return json(200, Object.assign({ is_setup_complete: true }, db.profile));
    }
    if (seg(0) === "support-actions") {
      if (method === "POST" && parts.length === 1) {
        var act = {
          id: uid("sa"), student_id: body.student_id, action_type: body.action_type || "note",
          description: body.description || null, action_date: body.action_date || new Date().toISOString().split("T")[0],
          completed: !!body.completed,
        };
        db.support.push(act); saveDb(db);
        return json(201, act);
      }
      if (method === "PATCH" && seg(1)) {
        var found = db.support.find(function (x) { return x.id === decodeURIComponent(seg(1)); });
        if (found) { found.completed = body.completed !== false; saveDb(db); return json(200, found); }
        return json(200, { id: seg(1), completed: body.completed !== false });
      }
      if (method === "GET") {
        var qs = query.get("student_id");
        return json(200, db.support.filter(function (x) { return !qs || x.student_id === qs; }));
      }
    }
    if (route === "reports/export") {
      var csv = "ICT Teacher — Demo report (fake seed data)\nName,Class,Average\n" +
        db.students.filter(function (s) { return !s.is_archived; }).map(function (s) {
          var m = computeSummary().students.find(function (x) { return x.id === s.id; });
          var c = db.classes.find(function (x) { return x.id === s.class_id; });
          return '"' + s.name + '","' + (c ? c.name : "") + '",' + (m && m.average != null ? m.average : "");
        }).join("\n") + "\n";
      return new Response(csv, { status: 200, headers: { "Content-Type": "text/csv", "Content-Disposition": 'attachment; filename="ict-demo-report.csv"' } });
    }
    if (method === "GET") return json(200, {});
    return json(404, { detail: "Demo mode: endpoint not available" });
  }

  function upsertAssessment(body, existing) {
    var a = existing || {
      id: uid("a"), class_id: body.class_id, name: body.name, assessment_type: body.assessment_type || "Test",
      date: body.date, max_mark: body.max_mark, passing_mark: body.passing_mark,
      weight: body.weight || 1, is_published: !!body.is_published, created_at: nowIso(), updated_at: nowIso(),
    };
    if (existing) {
      a.class_id = body.class_id || a.class_id; a.name = body.name || a.name;
      a.assessment_type = body.assessment_type || a.assessment_type; a.date = body.date || a.date;
      a.max_mark = body.max_mark || a.max_mark; a.passing_mark = body.passing_mark;
      a.weight = body.weight || a.weight; a.is_published = !!body.is_published; a.updated_at = nowIso();
    }
    if (!existing) db.assessments.push(a);
    var updated = 0;
    (body.results || []).forEach(function (r) {
      if (!r.student_id) return;
      var row = db.results.find(function (x) { return x.assessment_id === a.id && x.student_id === r.student_id; });
      var status = r.status === "absent" ? "absent" : "present";
      var score = status === "absent" ? null : (r.score == null ? null : num(r.score));
      var pct = score != null && num(a.max_mark) > 0 ? round2((score / num(a.max_mark)) * 100) : null;
      if (row) { row.score = score; row.status = status; row.percentage = pct; }
      else db.results.push({ id: a.id + "-" + r.student_id, assessment_id: a.id, student_id: r.student_id, score: score, status: status, percentage: pct });
      updated += 1;
    });
    saveDb(db);
    return json(existing ? 200 : 201, Object.assign({}, assessmentOut(a), { results_updated: updated }));
  }

  /* ---------------- install fetch interception ---------------- */
  var origFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      var urlStr = typeof input === "string" ? input : (input && input.url) || "";
      var u = new URL(urlStr, window.location.href);
      var idx = u.pathname.indexOf("/api/");
      if (idx !== -1) {
        var route = u.pathname.slice(idx + 5).replace(/\/$/, "");
        var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
        // FormData uploads: body parsed by handler stubs where relevant.
        if (init && init.body instanceof FormData) {
          return Promise.resolve(json(200, { imported: 0, skipped: 0, errors: ["Demo mode: Excel import is disabled — add students manually."] }));
        }
        return Promise.resolve(handle(method, route, u.searchParams, init || {}));
      }
    } catch (e) { /* fall through to real fetch */ }
    return origFetch(input, init);
  };

  /* ---------------- demo banner + prefilled login ---------------- */
  function showBanner() {
    if (document.getElementById("ict-demo-banner")) return;
    var bar = document.createElement("div");
    bar.id = "ict-demo-banner";
    bar.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:99999;" +
      "background:#0b0e14;color:#e2e8f0;border:2px solid #22d3ee;box-shadow:4px 4px 0 #7c3aed;" +
      "font-family:ui-monospace,Menlo,monospace;font-size:12px;padding:10px 14px;max-width:92vw;text-align:center;line-height:1.6";
    bar.innerHTML = "<b style='color:#facc15'>ICT TEACHER · LIVE DEMO</b><br>" +
      "Fake seed data — nothing real. Login: <b>demo</b> / <b>demo123</b> " +
      "<button id='ict-demo-reset' style='font:inherit;background:#7c3aed;color:#fff;border:0;padding:2px 8px;cursor:pointer;margin-left:6px'>Reset demo data</button>";
    document.body.appendChild(bar);
    var reset = document.getElementById("ict-demo-reset");
    if (reset) reset.addEventListener("click", function () {
      localStorage.removeItem(DB_KEY); localStorage.removeItem("ict_teacher_token");
      window.location.reload();
    });
    var u = document.getElementById("login-username");
    var p = document.getElementById("login-password");
    if (u && !u.value) u.value = "demo";
    if (p && !p.value) p.value = "demo123";
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", showBanner);
  else showBanner();
})();
