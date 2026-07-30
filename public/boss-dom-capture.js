(function () {
  const BRIDGE_SOURCE = 'job-collector-bridge';
  const RAW_CAPTURE_OBSERVED = 'raw_capture_observed';
  const DETAIL_PAGE_PATH = /\/job_detail\/([^/?#]+)\.html$/i;
  const state = {
    timer: 0,
    lastSignature: ''
  };

  function isBossDetailPage() {
    const hostname = window.location.hostname;
    return (hostname === 'zhipin.com' || hostname.endsWith('.zhipin.com'))
      && DETAIL_PAGE_PATH.test(window.location.pathname);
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

  function readFirst(selectors, maxLength) {
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        if (!isVisible(element)) continue;
        const text = normalizeText(element.textContent);
        if (text) return text.slice(0, maxLength || 5000);
      }
    }
    return '';
  }

  function readSectionAfterHeading(labels) {
    const headings = document.querySelectorAll('h2, h3, h4, [class*="title"]');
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

  function readLabels(selectors, excluded) {
    const values = [];
    for (const selector of selectors) {
      for (const element of document.querySelectorAll(selector)) {
        if (!isVisible(element)) continue;
        const text = normalizeText(element.textContent);
        if (!text || text.length > 40 || excluded.includes(text) || values.includes(text)) continue;
        values.push(text);
        if (values.length >= 20) return values;
      }
    }
    return values;
  }

  function findJobId() {
    const match = window.location.pathname.match(DETAIL_PAGE_PATH);
    if (!match || !match[1]) return '';
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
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
    if (!isBossDetailPage()) return null;

    const jobId = findJobId();
    const title = readFirst([
      '.job-name',
      '[class*="job-name"]',
      '[class*="jobName"]',
      '.job-detail-header h1',
      'h1'
    ], 300);
    const salary = readFirst(['.salary', '[class*="salary"]'], 200);
    const company = readFirst([
      '.company-name',
      '[class*="company-name"]',
      '[class*="companyName"]',
      'a[href*="/gongsi/"]'
    ], 300);
    const location = readFirst([
      '.job-location',
      '[class*="job-location"]',
      '[class*="location"]',
      '[class*="city"]'
    ], 200);
    const metadataText = readFirst([
      '.job-detail-header .info',
      '.job-info',
      '[class*="job-info"]',
      '[class*="job-meta"]'
    ], 500);
    const metadata = splitMetadata(metadataText);
    const description = normalizeText(readFirst([
      '.job-sec-text',
      '.job-description',
      '[class*="job-description"]',
      '[class*="jobDesc"]',
      '[class*="job-sec"]'
    ], 10000) || readSectionAfterHeading(['职位描述', '岗位描述', '工作内容']));
    const welfare = readLabels([
      '.job-sec-welfare span',
      '[class*="welfare"] span',
      '[class*="benefit"] span'
    ], [title, company, salary]);
    const labels = readLabels([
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
      url: window.location.href
    };
  }

  function captureVisibleJob() {
    const job = collectVisibleJob();
    if (!job) return;
    const signature = [window.location.href, job.jobName, job.brandName, job.salaryDesc, job.postDescription.slice(0, 160)].join('|');
    if (signature === state.lastSignature) return;
    state.lastSignature = signature;

    chrome.runtime.sendMessage({
      type: RAW_CAPTURE_OBSERVED,
      payload: {
        url: window.location.href,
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
    window.clearTimeout(state.timer);
    state.timer = window.setTimeout(captureVisibleJob, 500);
  }

  function install() {
    if (!isBossDetailPage()) return;
    scheduleCapture();
    if (document.body) {
      const observer = new MutationObserver(scheduleCapture);
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
    window.addEventListener('load', scheduleCapture, { once: true });
    window.addEventListener('popstate', scheduleCapture);
    window.addEventListener('hashchange', scheduleCapture);
  }

  window.addEventListener('pageshow', install);
  install();
}());
