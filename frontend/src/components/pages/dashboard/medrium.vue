<template>
  <div class="container">
    <!-- Header Section -->
    <header class="header">
      <a href="#" class="logo">MediumClone</a>
      <nav class="nav-links">
        <a href="#">Home</a>
        <a href="#">Explore</a>
        <a href="#">Write</a>
        <a href="#">Sign In</a>
      </nav>
    </header>

    <!-- Main Content Section -->
    <main class="main">
      <div class="content">
        <section class="articles">
          <article v-for="(article, index) in articles" :key="index" class="article">
            <img :src="article.image" alt="Article Image">
            <h2>{{ article.title }}</h2>
            <p>{{ article.description }}</p>
          </article>
        </section>

        <aside class="sidebar">
          <div class="box">
            <h3>Tags You Might Like</h3>
            <ul>
              <li v-for="(tag, index) in tags" :key="index"><a href="#">{{ tag }}</a></li>
            </ul>
          </div>

          <div class="box">
            <h3>Who to Follow</h3>
            <ul>
              <li v-for="(person, index) in people" :key="index"><a href="#">{{ person }}</a></li>
            </ul>
          </div>
        </aside>
      </div>
    </main>

    <!-- Footer Section -->
    <footer class="footer">
      <p>&copy; 2025 MediumClone - All Rights Reserved</p>
    </footer>
  </div>
</template>

<script>
export default {
  name: "MediumClone",
  data() {
    return {
      articles: [
        {
          image: "https://via.placeholder.com/800x400",
          title: "Exploring the Future of AI: What You Need to Know",
          description: "This article takes a deep dive into the current trends and future potential of artificial intelligence..."
        },
        {
          image: "https://via.placeholder.com/800x400",
          title: "The Rise of Remote Work: A New Era",
          description: "With more companies embracing remote work, here's a look at the pros, cons, and what it means for the future..."
        }
      ],
      tags: ["Technology", "Business", "AI", "Design", "Entrepreneurship"],
      people: [
        "John Doe - AI Enthusiast",
        "Jane Smith - Tech Writer",
        "Michael Lee - Startup Founder",
        "Sarah Kim - UX Designer",
        "Emily Clark - Digital Nomad"
      ]
    };
  }
};
</script>

<style scoped>
.container {
  font-family: 'Poppins', sans-serif;
  background: #f7f7f7;
  margin: 0;
}

.header {
  background: white;
  padding: 1rem 2rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.logo {
  font-size: 1.5rem;
  font-weight: 600;
  color: #333;
  text-decoration: none;
}

.nav-links a {
  margin-left: 1rem;
  text-decoration: none;
  color: #333;
}

.main {
  padding: 2rem 3rem;
}

.content {
  display: flex;
  justify-content: space-between;
  gap: 2rem;
}

.articles {
  width: 65%;
}

.article {
  background: #fff;
  padding: 1rem;
  margin-bottom: 2rem;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.article img {
  width: 100%;
  border-radius: 8px;
}

.article h2 {
  margin: 1rem 0 0.5rem;
  font-size: 1.5rem;
  color: #333;
}

.article p {
  color: #555;
}

.sidebar {
  width: 30%;
}

.box {
  background: white;
  padding: 1rem;
  margin-bottom: 2rem;
  border-radius: 8px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
}

.box h3 {
  margin-bottom: 1rem;
  font-size: 1.2rem;
}

.box ul {
  list-style: none;
  padding: 0;
}

.box ul li {
  margin-bottom: 0.5rem;
}

.box ul li a {
  color: #555;
  text-decoration: none;
}

.footer {
  background: white;
  text-align: center;
  padding: 1rem 2rem;
  font-size: 0.875rem;
  color: #555;
  margin-top: 3rem;
  box-shadow: 0 -2px 4px rgba(0, 0, 0, 0.05);
}
</style>
