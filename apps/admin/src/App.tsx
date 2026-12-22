import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { ProfilePage } from './features/account/pages/ProfilePage';
import { AssessmentEditorPage, AssessmentListPage } from './features/assessments/AssessmentPages';
import { CourseEditorPage, CourseListPage } from './features/assessments/CoursePages';
import { AnalyticsPage } from './features/analytics/pages/AnalyticsPage';
import { ParentsPage } from './features/parents/pages/ParentsPage';
import { TimetablePage } from './features/timetable/pages/TimetablePage';
import { LeaderboardsPage } from './features/assessments/LeaderboardsPage';
import { AuditLogPage } from './features/audit/pages/AuditLogPage';
import { DataTransferPage } from './features/data-transfer/DataTransferPage';
import { WaitlistPage } from './features/waitlist/pages/WaitlistPage';
import { ExamDatesPage } from './features/exam-dates/pages/ExamDatesPage';
import { RevisionCardsPage } from './features/revision-cards/pages/RevisionCardsPage';
import { ExamChecklistPage } from './features/exam-checklist/pages/ExamChecklistPage';
import { SubscriptionsPage, TransactionsPage } from './features/revenue/PaymentsPages';
import { CouponsPage, PlansPage } from './features/revenue/PlansCouponsPages';
import { CampaignEditorPage, CampaignsPage } from './features/engage/CampaignPages';
import { AdsPage, AffiliatesPage, BannersPage, SegmentsPage, TemplatesPage } from './features/engage/EngagePages';
import { PushSettingsPage } from './features/engage/PushSettingsPage';
import { BlogEditorPage, BlogListPage } from './features/content-admin/pages/BlogPages';
import { FeedEditorPage, FeedListPage } from './features/content-admin/pages/FeedPages';
import { MaterialEditorPage, MaterialListPage } from './features/content-admin/pages/MaterialPages';
import { MediaLibraryPage } from './features/content-admin/pages/MediaLibraryPage';
import { GroupsPage } from './features/content-admin/pages/GroupsPage';
import { TaxonomyPage } from './features/content-admin/pages/TaxonomyPage';
import { QuestionFormPage } from './features/questions/pages/QuestionFormPage';
import { QuestionListPage } from './features/questions/pages/QuestionListPage';
import { DashboardPage } from './features/dashboard/pages/DashboardPage';
import { UserDetailPage } from './features/users/pages/UserDetailPage';
import { UsersPage } from './features/users/pages/UsersPage';
import { ForgotPasswordPage } from './features/auth/pages/ForgotPasswordPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { CommentsPage } from './features/content/pages/CommentsPage';
import { ExamsAttendancePage } from './features/exams-attendance/pages/ExamsAttendancePage';
import { FeesPage } from './features/fees/pages/FeesPage';
import { LeadsPage } from './features/leads/pages/LeadsPage';
import { LiveClassesPage } from './features/live/pages/LiveClassesPage';
import { TeachersPage } from './features/live/pages/TeachersPage';
import { LmsPage } from './features/lms/pages/LmsPage';
import { NotificationsPage } from './features/notifications/pages/NotificationsPage';
import { InstitutePage } from './features/organizations/pages/InstitutePage';
import { PeopleAcademicPage } from './features/organizations/pages/PeopleAcademicPage';
import { InstituteRoute } from './features/platform/InstituteRoute';
import { AllInstitutesPage } from './features/platform/pages/AllInstitutesPage';
import { QuestionImportPage } from './features/questions/pages/QuestionImportPage';
import { QuestionPreviewPage } from './features/questions/pages/QuestionPreviewPage';
import { QuestionReviewPage } from './features/questions/pages/QuestionReviewPage';
import { ReauthDialog } from './features/security/ReauthDialog';
import { SessionsPage } from './features/security/pages/SessionsPage';
import { SettingsPage } from './features/security/pages/SettingsPage';
import { StaffRolesPage } from './features/security/pages/StaffRolesPage';
import { SystemPage } from './features/system/pages/SystemPage';
import { InstituteDashboardPage } from './features/reports/pages/InstituteDashboardPage';

export default function App() {
  return (
    <>
    <ReauthDialog />
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route element={<AppShell />}>
        {/* Rebuilt pages */}
        <Route index element={<DashboardPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="users/:id" element={<UserDetailPage />} />
        <Route path="settings/audit" element={<AuditLogPage />} />
        <Route path="roles" element={<StaffRolesPage />} />
        <Route path="settings/sessions" element={<SessionsPage />} />
        <Route path="settings/general" element={<SettingsPage />} />
        <Route path="revenue/plans" element={<PlansPage />} />
        <Route path="revenue/coupons" element={<CouponsPage />} />
        <Route path="revenue/transactions" element={<TransactionsPage />} />
        <Route path="revenue/subscriptions" element={<SubscriptionsPage />} />
        <Route path="engage/campaigns" element={<CampaignsPage />} />
        <Route path="engage/campaigns/new" element={<CampaignEditorPage />} />
        <Route path="engage/campaigns/:id" element={<CampaignEditorPage key="edit" />} />
        <Route path="engage/segments" element={<SegmentsPage />} />
        <Route path="engage/templates" element={<TemplatesPage />} />
        <Route path="engage/ads" element={<AdsPage />} />
        <Route path="engage/push-settings" element={<PushSettingsPage />} />
        <Route path="engage/banners" element={<BannersPage />} />
        <Route path="engage/affiliates" element={<AffiliatesPage />} />
        <Route path="waitlist" element={<WaitlistPage />} />
        <Route path="exam-dates" element={<ExamDatesPage />} />
        <Route path="revision-cards" element={<RevisionCardsPage />} />
        <Route path="exam-checklist" element={<ExamChecklistPage />} />
        <Route path="assessments/quizzes" element={<AssessmentListPage kind="quizzes" />} />
        <Route path="assessments/quizzes/new" element={<AssessmentEditorPage key="qn" kind="quizzes" />} />
        <Route path="assessments/quizzes/:id" element={<AssessmentEditorPage key="qe" kind="quizzes" />} />
        <Route path="assessments/mocks" element={<AssessmentListPage kind="mocks" />} />
        <Route path="assessments/mocks/new" element={<AssessmentEditorPage key="mn" kind="mocks" />} />
        <Route path="assessments/mocks/:id" element={<AssessmentEditorPage key="me" kind="mocks" />} />
        <Route path="courses" element={<CourseListPage />} />
        <Route path="courses/new" element={<CourseEditorPage />} />
        <Route path="courses/:id" element={<CourseEditorPage />} />
        <Route path="leaderboard" element={<LeaderboardsPage />} />
        <Route path="content/classes" element={<TaxonomyPage key="CLASSES" tab="CLASSES" />} />
        <Route path="content/exams" element={<TaxonomyPage key="EXAMS" tab="EXAMS" />} />
        <Route path="content/groups" element={<GroupsPage />} />
        <Route path="content/materials" element={<MaterialListPage />} />
        <Route path="content/materials/new" element={<MaterialEditorPage />} />
        <Route path="content/materials/:id" element={<MaterialEditorPage />} />
        <Route path="content/blogs" element={<BlogListPage />} />
        <Route path="content/blogs/new" element={<BlogEditorPage />} />
        <Route path="content/blogs/:id" element={<BlogEditorPage />} />
        <Route path="content/feed" element={<FeedListPage />} />
        <Route path="content/feed/new" element={<FeedEditorPage />} />
        <Route path="content/feed/:id" element={<FeedEditorPage />} />
        <Route path="content/media" element={<MediaLibraryPage />} />
        <Route path="content/data" element={<DataTransferPage />} />
        <Route path="content/questions" element={<QuestionListPage />} />
        <Route path="content/questions/import" element={<QuestionImportPage />} />
        <Route path="content/questions/:id" element={<QuestionPreviewPage />} />
        <Route path="content/questions/:id/review" element={<QuestionReviewPage />} />
        <Route path="institutes" element={<AllInstitutesPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="live/classes" element={<LiveClassesPage />} />
        <Route path="live/teachers" element={<TeachersPage />} />
        <Route path="content/questions/new" element={<QuestionFormPage />} />
        <Route path="content/questions/:id/edit" element={<QuestionFormPage />} />
        <Route path="settings/profile" element={<ProfilePage />} />
        <Route path="content/comments" element={<CommentsPage />} />
        <Route path="system" element={<SystemPage />} />

        {/* Legacy pages: restyled phase by phase, removed from here as they are rebuilt */}
        <Route element={<InstituteRoute />}>
          <Route path="institute-dashboard" element={<InstituteDashboardPage />} />
          <Route path="institute" element={<InstitutePage />} />
          <Route path="people" element={<PeopleAcademicPage />} />
          <Route path="fees" element={<FeesPage />} />
          <Route path="leads" element={<LeadsPage />} />
          <Route path="timetable" element={<TimetablePage />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="exams-attendance" element={<ExamsAttendancePage />} />
          <Route path="lms" element={<LmsPage />} />
          <Route path="parents" element={<ParentsPage />} />
        </Route>
        <Route path="marketing" element={<Navigate to="/engage/campaigns" replace />} />
        <Route path="monetization" element={<Navigate to="/engage/banners" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </>
  );
}
