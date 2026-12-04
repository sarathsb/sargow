import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CommentStatus, ContentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';

const COMMENT_AUTHOR = { select: { id: true, displayName: true } };

@Injectable()
export class BlogEngagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async assertPublished(blogId: string) {
    const blog = await this.prisma.blog.findFirst({
      where: { id: blogId, status: ContentStatus.PUBLISHED, deletedAt: null },
      select: { id: true },
    });
    if (!blog) throw new NotFoundException('Blog not found');
  }

  async listComments(blogId: string) {
    await this.assertPublished(blogId);
    return this.prisma.blogComment.findMany({
      where: { blogId, status: CommentStatus.VISIBLE, deletedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        body: true,
        createdAt: true,
        user: COMMENT_AUTHOR,
      },
    });
  }

  async addComment(blogId: string, userId: string, body: string) {
    await this.assertPublished(blogId);
    return this.prisma.blogComment.create({
      data: { blogId, userId, body: body.trim() },
      select: {
        id: true,
        body: true,
        createdAt: true,
        user: COMMENT_AUTHOR,
      },
    });
  }

  async deleteOwnComment(commentId: string, userId: string) {
    const comment = await this.prisma.blogComment.findFirst({
      where: { id: commentId, deletedAt: null },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.userId !== userId) {
      throw new ForbiddenException('You can only delete your own comment');
    }
    await this.prisma.blogComment.update({
      where: { id: commentId },
      data: { deletedAt: new Date() },
    });
    return { deleted: true };
  }

  async like(blogId: string, userId: string) {
    await this.assertPublished(blogId);
    await this.prisma.blogLike.upsert({
      where: { blogId_userId: { blogId, userId } },
      create: { blogId, userId },
      update: {},
    });
    return this.likeState(blogId, true);
  }

  async unlike(blogId: string, userId: string) {
    await this.prisma.blogLike.deleteMany({ where: { blogId, userId } });
    return this.likeState(blogId, false);
  }

  private async likeState(blogId: string, liked: boolean) {
    const likeCount = await this.prisma.blogLike.count({ where: { blogId } });
    return { liked, likeCount };
  }

  async myLikedBlogIds(userId: string) {
    const rows = await this.prisma.blogLike.findMany({
      where: { userId },
      select: { blogId: true },
      orderBy: { createdAt: 'desc' },
      take: 2000,
    });
    return rows.map((r) => r.blogId);
  }

  adminListComments(status?: CommentStatus) {
    return this.prisma.blogComment.findMany({
      where: { deletedAt: null, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        body: true,
        status: true,
        createdAt: true,
        user: COMMENT_AUTHOR,
        blog: { select: { id: true, slug: true, title: true } },
      },
    });
  }

  async moderateComment(
    commentId: string,
    status: CommentStatus,
    actorId: string,
  ) {
    const before = await this.prisma.blogComment.findFirst({
      where: { id: commentId, deletedAt: null },
    });
    if (!before) throw new NotFoundException('Comment not found');
    const after = await this.prisma.blogComment.update({
      where: { id: commentId },
      data: { status },
    });
    await this.audit.log({
      actorId,
      action: 'BLOG_COMMENT_MODERATED',
      entityType: 'BlogComment',
      entityId: commentId,
      before,
      after,
    });
    return after;
  }
}
