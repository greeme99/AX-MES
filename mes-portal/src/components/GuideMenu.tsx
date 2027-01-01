"use client";
// 사용자 가이드 버튼: 새 창의 전체 화면(/guide)으로 연다(STD-UI-10).
import { BookOpen } from 'lucide-react'

export default function GuideMenu() {
  // 이 창에 이름을 붙여 가이드가 돌아올 수 있게 한다.
  const open = () => {
    window.name = "ax-mes-main";
    window.open("/guide#playbook", "ax-mes-guide")?.focus();
  };
  return (
    <button type="button" aria-label="사용자 가이드" title="새 창에서 열기" onClick={open}
      className="flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-2 text-xs text-white hover:bg-navy-700">
      <BookOpen aria-hidden="true" className="h-4 w-4" />사용자 가이드
    </button>
  );
}
