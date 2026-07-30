(function () {
  const RAW_CAPTURE_OBSERVED = 'raw_capture_observed';
  const DETAIL_PAGE_PATH = /\/job_detail\/([^/?#]+)\.html$/i;
  const state = {
    timer: 0,
    observer: null,
    installed: false,
    lastClickedJobUrl: '',
    lastSignature: ''
  };

  function isBossPage() {
    const hostname = window.location.hostname;
    return hostname === 'zhipin.com' || hostname.endsWith('.zhipin.com');
  }

  function normalizeText(value) {
    return String(value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n\s*\n\s*\n+/g, '\n\n')
      .trim();
  }

  function isVisible(element) {
    if (!(element instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    return style.display !== 'none'
      && style.visibility !== 'hidden'
      && rect.width > 0
      && rect.height > 0;
  }

  function readFirst(root, selectors, maxLength, excluded) {
    const excludedValues = excluded || [];
    for (const selector of selectors) {
      for (const element of root.querySelectorAll(selector)) {
        if (!isVisible(element)) continue;
        const text = normalizeText(element.textContent);
        if (text && !excludedValues.includes(text)) return text.slice(0, maxLength || 5000);
      }
    }
    return '';
  }

  function readSectionAfterHeading(root, labels) {
    const headings = root.querySelectorAll('h2, h3, h4, [class*="title"]');
    for (const heading of headings) {
      if (!isVisible(heading)) continue;
      const headingText = normalizeText(heading.textContent);
      if (!labels.some((label) => headingText === label || headingText.indexOf(label) === 0)) continue;

      const parent = heading.parentElement;
      const siblingText = parent && parent.nextElementSibling && normalizeText(parent.nextElementSibling.textContent);
      if (siblingText && siblingText.length > 10) return siblingText.slice(0, 10000);

      const parentText = parent && normalizeText(parent.textContent).replace(headingText, '').trim();
      if (parentText && parentText.length > 10) return parentText.slice(0, 10000);
    }
    return '';
  }

  function readLabels(root, selectors, excluded) {
    const values = [];
    for (const selector of selectors) {
      for (const element of root.querySelectorAll(selector)) {
        if (!isVisible(element)) continue;
        const text = normalizeText(element.textContent);
        if (!text || text.length > 40 || excluded.includes(text) || values.includes(text)) continue;
        values.push(text);
        if (values.length >= 20) return values;
      }
    }
    return values;
  }

  function findJobId(url) {
    let pathname = '';
    try {
      pathname = new URL(url, window.location.href).pathname;
    } catch {
      return '';
    }
    const match = pathname.match(DETAIL_PAGE_PATH);
    if (!match || !match[1]) return '';
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  function findDetailPanel() {
    const headings = document.querySelectorAll('h2, h3, h4, [class*="title"]');
    for (const heading of headings) {
      if (!isVisible(heading) || normalizeText(heading.textContent) !== '职位描述') continue;
      let node = heading;
      let fallback = heading.parentElement;

      for (let depth = 0; depth < 10 && node && node !== document.body; depth += 1) {
        const text = normalizeText(node.textContent);
        const rect = node.getBoundingClientRect();
        const containsAction = text.includes('立即沟通');
        const looksLikeRightPanel = rect.width >= window.innerWidth * 0.35
          && rect.left >= window.innerWidth * 0.2
          && text.length < 30000;

        if (looksLikeRightPanel) fallback = node;
        if (containsAction && looksLikeRightPanel) return node;
        node = node.parentElement;
      }
      return fallback;
    }
    return null;
  }

  function scoreJobLink(link, panel, title, company) {
    if (!isVisible(link)) return -1;
    const text = normalizeText(link.textContent);
    let score = 0;
    if (panel.contains(link)) score += 8;
    if (title && text.includes(title)) score += 6;
    if (company && text.includes(company)) score += 3;
    if (link.href === state.lastClickedJobUrl) score += 5;
    if (link.closest('[class*="active"], [class*="selected"], [aria-current="true"]')) score += 4;
    return score;
  }

  function findJobUrl(panel, title, company) {
    if (DETAIL_PAGE_PATH.test(window.location.pathname)) return window.location.href;

    const links = Array.from(document.querySelectorAll('a[href*="/job_detail/"]'))
      .filter((link) => findJobId(link.href));
    const ranked = links
      .map((link) => ({ link, score: scoreJobLink(link, panel, title, company) }))
      .filter((item) => item.score >= 0)
      .sort((left, right) => right.score - left.score);

    if (ranked.length && ranked[0].score > 0) return ranked[0].link.href;
    if (findJobId(state.lastClickedJobUrl)) return state.lastClickedJobUrl;
    return '';
  }

  function splitMetadata(text) {
    return normalizeText(text)
      .split(/[·|｜]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function pickMetadata(items, pattern) {
    return items.find((item) => pattern.test(item)) || '';
  }

  function collectVisibleJob() {
    if (!isBossPage()) return null;
    const panel = findDetailPanel();
    if (!panel) return null;

    const title = readFirst(panel, [
      '.job-name',
      '[class*="job-name"]',
      '[class*="jobName"]',
      '.job-detail-header h1',
      'h1',
      'h2'
    ], 300, ['职位描述', '工作地址']);
    const salary = readFirst(panel, ['.salary', '[class*="salary"]'], 200);
    const company = readFirst(panel, [
      '.company-name',
      '[class*="company-name"]',
      '[class*="companyName"]',
      'a[href*="/gongsi/"]'
    ], 300);
    const jobUrl = findJobUrl(panel, title, company);
    const jobId = findJobId(jobUrl);
    const location = readFirst(panel, [
      '.job-location',
      '[class*="job-location"]',
      '[class*="location"]',
      '[class*="city"]'
    ], 200);
    const metadataText = readFirst(panel, [
      '.job-detail-header .info',
      '.job-info',
      '[class*="job-info"]',
      '[class*="job-meta"]'
    ], 500);
    const metadata = splitMetadata(metadataText);
    const description = normalizeText(readFirst(panel, [
      '.job-sec-text',
      '.job-description',
      '[class*="job-description"]',
      '[class*="jobDesc"]',
      '[class*="job-sec"]'
    ], 10000) || readSectionAfterHeading(panel, ['职位描述', '岗位描述', '工作内容']));
    const welfare = readLabels(panel, [
      '.job-sec-welfare span',
      '[class*="welfare"] span',
      '[class*="benefit"] span'
    ], [title, company, salary]);
    const labels = readLabels(panel, [
      '.job-tag-list span',
      '.job-labels span',
      '[class*="job-tag"] span',
      '[class*="job-label"] span'
    ], [title, company, salary, ...welfare]);

    if (!jobId || !title || (!description && !salary && !company)) return null;

    return {
      encryptJobId: jobId,
      jobName: title,
      brandName: company,
      salaryDesc: salary,
      cityName: location,
      jobDegree: pickMetadata(metadata, /博士|硕士|本科|大专|学历不限|不限/),
      jobExperience: pickMetadata(metadata, /经验不限|在校生|应届生|经验/),
      postDescription: description,
      jobLabels: labels,
      welfareList: welfare,
      url: jobUrl
    };
  }

  function captureVisibleJob() {
    const job = collectVisibleJob();
    if (!job) return;
    const signature = [job.url, job.jobName, job.brandName, job.salaryDesc, job.postDescription.slice(0, 160)].join('|');
    if (signature === state.lastSignature) return;
    state.lastSignature = signature;

    chrome.runtime.sendMessage({
      type: RAW_CAPTURE_OBSERVED,
      payload: {
        url: job.url,
        method: 'DOM',
        responseType: 'dom',
        responseBody: JSON.stringify({ kind: 'job_detail', job }),
        source: 'dom'
      }
    }, function () {
      void chrome.runtime.lastError;
    });
  }

  function scheduleCapture() {
    if (state.timer) return;
    state.timer = window.setTimeout(function () {
      state.timer = 0;
      captureVisibleJob();
    }, 350);
  }

  function rememberClickedJob(event) {
    if (!(event.target instanceof Element)) return;
    let link = event.target.closest('a[href*="/job_detail/"]');
    if (!link) {
      const card = event.target.closest('li, [class*="job-card"], [class*="job-list"]');
      link = card && card.querySelector('a[href*="/job_detail/"]');
    }
    if (link && findJobId(link.href)) state.lastClickedJobUrl = link.href;
    scheduleCapture();
  }

  function install() {
    if (!isBossPage() || state.installed) return;
    if (!document.body) {
      window.addEventListener('DOMContentLoaded', install, { once: true });
      return;
    }

    state.installed = true;
    scheduleCapture();
    state.observer = new MutationObserver(scheduleCapture);
    state.observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.addEventListener('click', rememberClickedJob, true);
    window.addEventListener('load', scheduleCapture, { once: true });
    window.addEventListener('popstate', scheduleCapture);
    window.addEventListener('hashchange', scheduleCapture);
  }

  window.addEventListener('pageshow', install);
  install();
}());
